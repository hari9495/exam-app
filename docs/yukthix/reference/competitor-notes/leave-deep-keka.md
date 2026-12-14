# Keka: Leave, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins or forms were used.

## Method and sources
- **Help centre.** The pages at help.keka.com (`/admin/...` and `/hc/en-us/articles/...`) sit behind a Zendesk sign-in or a Cloudflare 403. The public Zendesk Help Center API (`https://help.keka.com/api/v2/help_center/en-us/articles.json`) does work. It returned all **2,435 articles in 278 sections** as of 14 Dec 2026.
  - **209 articles were in scope for Leave** and all of them were read. They came from these help-centre sections (article counts in brackets):
    - Leave & Attendance > Leave & Attendance FAQs > Leave Management System (88);
    - Leave & Attendance > Leave Management system (23);
    - Leave & Attendance > Leave & Attendance FAQs > Leave Year-End Processing (15);
    - Leave & Attendance > Leave Year-End Processing > FAQ's (30), How to? (2), Do's & Don'ts during Year End Processing (1), Troubleshooting (1);
    - Leave & Attendance > Leave & Attendance FAQs > Reports (5) and Leave & Attendance > Reports (1);
    - Leave & Attendance > Feature Updates (3), Leave & Attendance root (1), and Feature updates 2025 > October, 2026 > January, February, May (1 each);
    - FAQs > Leave & Attendance (21, mostly short pointers and video stubs);
    - Admin Actions > Leave and Attendance (9, video academy items, mostly stubs);
    - Employee Actions > Leave & Attendance (1), Employee's User Guide > Leave and Attendance (2);
    - Manager Actions > Leave and Attendance / Leave & Attendance (2).
  - The input had no separate Mobile app or Full and Final sections for Leave; mobile and F&F points below come from mentions inside the Leave articles.
  - Each bullet group cites its source. A bare number such as `39946715159953` is a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`.
  - "Upd" is the date the article was last updated, not the release date. Most Leave FAQ articles carry Upd 2025-12-22 (a bulk re-save); the YEP FAQ set carries Upd 2026-11-30.
- **[marketing]** marks a keka.com product page (https://www.keka.com/leave-management-system, read 14 Dec 2026). These are vendor claims that I did not verify. They are collected in section 20.
- Navigation paths are written as the help centre gives them. Keka's admin area for leave is **Time Attend** (also written "Time & Attendance" / "Time and Attendance"). Employee area is **Me > Leave**; manager area is **My Team > Leave**.

## Quick map of the Leave module
- **Time Attend > Leave > Leave Plans:** list of plans (left pane); per plan a Configuration tab listing leave types with Setup / Update / View / Delete in the 3-dot menu; plan 3-dot menu: Edit, Delete, Make default, Archive, Clone. Year End Processing lives inside each plan (Begin / Preview Year End Process, View Processing Results).
- **Time Attend > Leave > Leave Types:** master list of leave types (name, short code, description, gender/marital/age limits, reasons). Comp Offs is one row here.
- **Time Attend > Leave > Leave Balance:** per-employee balance list with pencil "Edit Leave Balance".
- **Time Attend > Leave > Initial Adjustments:** Import Consumed/Availed Leave Balance, Import Carryover Balance.
- **Time Attend > Shifts > Weekly Offs & Holidays > Holidays:** holiday plans (lists), floater/optional marking, Excel import.
- **Time Attend > Approvals > Leave tab:** pending leave approvals, bulk approve/reject, edit unapproved leave.
- **Time Attend > Dashboard > Leave Summary / Leave Analytics:** today's stats, past-date graphs, leaderboards.
- **Time Attend > Reports > Leave Reports:** about 20 standard leave reports plus Create Custom Report.
- **Time Attend > Settings > General Settings:** default display unit for leave (Days/Hours). **Time Attend > Settings > Device Clocking:** penalise even if biometric offline.
- **Time Attend > Attendance Tracking > Penalization Policy** and **Regularize & Cancel Penalties:** attendance penalties that deduct leave.
- **Payroll:** Leave Encashment policies and formula (used by YEP and F&F); Leave Advance Policies.
- **Global Settings > Communications > Event Triggers > Leave:** e.g. Leave Expiry Reminder Notification.
- **Employee profile > Job > Employee Time:** Leave Plan and Holiday Calendar fields (pencil to change; also used for deputation pause/resume). **Employee profile > Time > Leave:** Request Leave on behalf, Leave History actions, Compensatory Off Requests History, Leave Balance > Update Leave Balance.
- **Org > Dashboard > Summary > Quicklinks > Import Employee Job Details:** bulk leave-plan assignment.
- **Me > Leave:** Summary (balances, pending requests, Leave History), Request Leave, Request Credit for Compensatory Off, Fetch pending comp-off credits, Request Leave Encashment, Leave Policy Explanation.
- **My Team > Leave:** Leave Overview, Leave Approvals, Penalized Leave, Past Leave Requests, Encashment Requests, Reports (Direct / Indirect Reports split, department dropdown for department heads).

---

## 1. Leave types (families, master settings, eligibility)

### Four leave-type families
- Keka supports four families of leave type added to a plan: **Regular Leave**, **Incident Leave**, **Compensatory Off (Comp offs)**, **Unpaid Leave**. Each leave type added to a plan controls availability and the criteria on which it is accrued and consumed. [39946768242833, Upd 2026-10-23; 39946751697297]
- Regular = sick, casual, earned, annual, custom org-specific. Incident = significant life events or emergencies (maternity/paternity, birthday, anniversary, marriage, medical/family emergencies). Unpaid = time off when balances are exhausted. Comp Off = credits for working holidays/off days. [39946598356497; 39946699813137; 39946786434961]
- Floater Leave is added from the Incident family ("select Floater Leave under Incident"). [39946616007185]
- Section sets per family: Regular has Accrual, Leave Application, Approval, Probation, Notice Period, Year-End Processing. Incident has Accrual, Leave Application, Approval Chain, Probation, Notice Period (no YEP section listed). Comp off has Accrual, Leave Application, Approval, Year-End Processing. Unpaid has Accrual, Leave Application, Approval Chain only. [39946786434961; 39946699813137; 39946758577169; 39946779391249]

### Leave type master (Time Attend > Leave > Leave Types)
- Standard leave types are pre-listed; activate them or click +Add Leave Type > choose family > Name + Short Code (e.g. Sick Leave, SL). [39946598356497]
- Edit icon under Actions: change Name, Short Code, Description > Update. Optional: let employees view the description; **Limit by gender**; **Restrict by marital status**; **Provide a list of reasons** for leave requests; optionally mark the leave for specific purposes such as medical needs (for compliance). [39946561302801; 39946617350289; 39946598356497]
- Comp Off configuration: Time & Attendance > Leave > Leave Types > Comp Offs > Edit; if missing, +Add Leave Type and create it. [53675523826577, Upd 2026-12-03]

### Age-based eligibility (Restrict by Age Range) (Upd 2026-11-10)
- New eligibility on a leave type in addition to Gender and Marital Status: Minimum Age, Maximum Age, or both. Range 0 to 100; at least one value required; limits are **inclusive**. Available in all plans.
- Age is checked on the **leave start date**, not the submit date (example: leave from 1 April, employee turns 51 on 15 March, range 18-50: not eligible). Birthday during the leave does not make an eligible request ineligible.
- Employee without Date of Birth is ineligible and is prompted to update DOB (only for age-restricted types).
- Validations: "Minimum age cannot exceed maximum age"; "At least one age value must be provided"; "Age must be between 0 and 100".
- All configured criteria must be met (example: female + married + 20-40: a 35-year-old single female fails on marital status). Ineligible request is blocked before it reaches approvers. Leave Policy Explanation shows the age rule. Existing types stay unrestricted until an admin enables it.
- Src: 52860050401425, 52860050475025 (duplicates, Upd 2026-11-10)

## 2. Leave plans and assignment

### Creating a leave plan
- Path: Time Attend > Leave > Leave Plans > +Add Leave Plan. Fields: Leave Plan Name, Description (optional), **Leave Calendar Year Start Month** (typically Jan-Dec or Apr-Mar) or **From Employee Joining Date** (anniversary-based calendar per employee).
- Leave Policy Explanation: upload a custom policy document (employees can download it from their portal) or let Keka auto-generate the explanation from the configuration.
- **The leave calendar year cannot be changed once the plan is created.**
- After saving, Configuration tab > +Add leave type > tick types in the pop-up > Save > click Setup next to each new type to configure accrual, accumulation, application and other rules. Changes to a plan apply to every employee assigned to it.
- Plan 3-dot menu: Edit, Delete, Make default, Archive, Clone.
- Plans can be made per department, location or employee group.
- Src: 39946715159953 (Upd 2026-11-03); 39946542199825; 39946662867601; stubs 39946923800721, 39946887175697

### Clone, delete, remove a leave type
- Clone: Leave Plans > 3 dots on plan > Clone Leave Plan > name (+ optional description) > select leave types to clone > Clone; settings are copied. [39946659741713; stub 39946902718481]
- Delete: 3 dots > Delete Plan. **Blocked** if the plan is marked Default or still has active **or relieved** employees. If deletion fails, run Org > Dashboard > Employee Reports > Employee Master Details, find exited employees still on the plan, change their plan, retry. [39946587252497]
- Remove a leave type from a plan: 3 dots on the type > Delete > confirm. Effective immediately: employees can no longer see or apply; past applied leave stays in Leave History. [39946560192657]
- Upload/replace custom policy document later: plan > Edit > Upload custom leave policy document > Upload Document > Update. [39946661437457]

### Assigning plans to employees
- Individual: profile > Job > Employee Time > pencil next to Leave Plan > choose **Correction of Data** or **Leave Plan Change** > new plan > Note > Update. [39946723099281, Upd 2026-11-16; 39946571508881]
- Bulk: Org > Dashboard > Summary > Quicklinks/Bulk Operations > Import Employee Job Details > select work location > Download Excel Template (All Employees or Only group of employees with filters) > set Leave Plan via cell dropdown + mandatory fields > Upload Excel File > Match Columns > Continue > Preview Data (fix errors and re-upload) > Complete. [39946517440529; 39946571508881; stub 39946913181585]
- Rule: **the Leave module cannot be disabled for an employee while keeping portal access.** To stop someone applying, do not assign a leave plan. [39946723099281]

### Balance effects of changing plan
- Mid-cycle switch: old plan accruals stop at its end date (e.g. 30 June), new plan accrues from assignment date (1 July). Pro-rata formula: Accrued = Annual Entitlement x Remaining Days / Total Days in Year. Example: 6 days under old plan (1/month to June) + 1.5/month x 6 under new plan = 15. [39946700522385]
- New plan's carryover and expiry rules take precedence: if the new plan disallows carryover, unused leave may expire; excess over a limited carryover is not retained. Admins can manually adjust balances; document adjustments for audit. [39946822173457]
- Do not move employees between plans until YEP is complete (causes balance errors). Moving an employee after YEP on the old plan and then running YEP on the new plan can show the YEP balance twice on the profile; fix with manual adjustment and keep one active plan. [39946768176529; 40781320428049]

### Changing calendar year to financial year
- Not possible inside an existing plan. Approach: extract balances (report) > create a new plan with the new start month (e.g. April) > clone leave types into it > assign employees > Import Carryover to bring balances across. Balances do not carry over automatically; they are recalculated on the new calendar year.
- Download all Leave Balance and Leave Transaction reports first: existing leave data is lost when the employee moves to the new plan. Do it after completing the current YEP cycle; mid-cycle change risks duplicate accruals, lost history, misaligned payroll/attendance reports. YEP FAQ says do it with Support's help.
- Src: 39946522479121; 39946630989201; 40771908339857; 40781183932945; 53551147421457

### Deputation (international assignment) leave handling (Jan 2026)
- Profile > Update Leave Plan > **Pause Current Plan** (home) + assign host-country plan > Save. System snapshots home balances, freezes home plan, activates host plan, and **cancels future-dated home-plan leave requests** from the deputation date.
- Home accruals before deputation count; no accruals on the frozen plan; host plan follows host rules. Employee sees only host balances; home history stays in reports.
- Return: **Resume Previous Plan** > choose Carry Forward (add stored balances to new year) or Reset to Zero > Save; home plan unfrozen, balances restored, host plan frozen, accruals resume next posting date.
- PL/CL/SL (periodic accrual) prorated to deputation date and restored with positive/negative balances; maternity/paternity/bereavement/adoption (non-accrual) stored and restored as-is.
- YEP runs only on the active plan; home-plan YEP cannot run while frozen.
- Limits: one frozen plan per employee; sequential deputations (Home > Host > Home > Host) not supported in Phase 1; exits during deputation need manual handling of home balances; plan deletion restricted while employees are deputed; new leave types added during deputation appear with zero; policy changes do not alter snapshots; requests overlapping deputation/repatriation dates auto-cancelled.
- Deputation Summary Report: employee, home/host plan, dates, home snapshot, host live balances; filterable/exportable.
- Privilege: controlled by **Update Employee Job Info** privilege.
- Src: 43782321978129 (Upd 2026-02-27); 44257093387025 (release note)

## 3. Accrual

### Yearly quota and allocation
- Accrual > Yearly Quota: **Days or Hours**; a number of days/hours per year or **Unlimited**. Update the annual quota by changing the "x days per year" value. [39946786434961; 39946634132625; stub 39946881254289]
- Allocation & Accrual Rate: **Leave accrued periodically** (monthly, quarterly, half-yearly/semi-annually, annually) on a chosen day of the month (e.g. 1st); or **Leave Quota Available Immediately** (full quota at start of the leave year). [39946576049809; 39946786434961; stubs 39946909744273, 39946921293841]
- **Uneven accruals:** with Days quota + periodic accrual, tick "Leave accrual varies each month" > a table (e.g. 12 boxes for monthly) where each period can have its own value, including zero. Incompatible with: proration on joining (complete setting), proration on exit (date range removed), tenure-based accruals, and plans whose calendar starts from joining date. Known anomaly: if all 12 days accrue in September, an August joiner (prorated quota 8) can still get 12 in September. [39946666968465]
- **Accrual based on attendance / hours worked:** Allocation & Accrual Rate > "Leave accrues based on attendance", e.g. for every 5 days worked accrue 1 day, or every 40 hours worked accrue 1 hour (or 1 hour per 20 hours). Calculated daily with up to 24-hour delay; hourly leave uses effective hours, day leave uses working days only. Employees see accrual logs (date, hours worked, leave added) and a breakdown in the leave explanation; reports use the real-time accruals. [41824622752401; 39946827847313]
- Tenure-based accrual exists (named as incompatible with uneven accrual; "based on tenure" listed as an accrual option). [39946666968465; 39946715159953]
- Any change to the Leave Accrual process needs a **Leave summary recalculation by Keka support**; restriction changes apply immediately. [39946524684305]

### Accrual restrictions
- **Expiry:** "Leave expires after X days from the date of credit" (used e.g. for comp-offs). Enhanced expiry adds expiry at end of month, quarter or year. [39946615354897; 39946752097041; stub 39946898729873]
- **Stop when on leave too long:** "No leave is accrued if an employee is on any leave for more than __ days in the previous accrual period"; resumes once below the number. [39946804839825; stub 39946907502097]
- **Balance cap:** "No leave are accrued when the total leave balance exceeds __ days"; at or above the cap, no further accrual. [39946523401745]
- **Restrict accrual based on attendance:** set number of days; Attendance cycle start date; weekly off considered present if present for more than X days; holiday considered present if present for more than X days. [39946572731409]
- "Leave will not accrue if the employee is on probation" option. [39946786434961]

### Extra leave and negative balance
- Accrual > Extra Leave: "Allow Reporting Managers to grant more leave than accrued balance"; "Employees can take __ leave more than their balance". Options: **Within yearly quota** (extra limited to annual quota) or **Beyond yearly quota** (choose how the negative balance is treated at year end, e.g. nullify or reset to zero). [39946594112913; 39946786434961]
- Report "Employees with Negative Leave Balance". [39946772266257]

### Probation and joining
- Probation > Accrual for Probation > enable "During Probation accrue leave": **Start accruing immediately**, **Start accruing after X days from the joining date**, or **Accrue X days of leave per month during probation**. After probation the system switches to the annual quota, prorated on remaining calendar days. Check the plan type (calendar vs joining date) when troubleshooting. [39946636706193, Upd 2026-07-08]
- First-month proration: "Prorate leave in the 1st month of joining based on" **accrual from date of joining** or **range of dates** within the month. [39946531846673]
- Joining Date Rule (Leave Application Rules): prevent leave being awarded if an employee joins after a specific day of the month. [39946786434961]
- Balance not adjusted after confirmation: check Probation End Date/status, Accrual for Probation settings, calendar vs joining-date plan, regular accrual. End probation at Profile > Job > In Probation? > Edit > End Probation. [52569982577297, Upd 2026-11-02]

### Rounding
- Leave Application Rules > "Round leave balances __ to the __ day": nearest, up or down; half day or full day. Effective immediately for everyone on the plan. [39946526069137; stub 39946907308177]

## 4. Applying leave (rules and restrictions)

### Employee flow
- Me > Leave > Summary > Request Leave (also from the Leave widget on the dashboard) > Select Date (From/To) > Leave Type > **Full days** or **Custom** (1st/2nd half on start and end dates; specific hours for hourly types) > Note (**mandatory** in the employee guide) > optional **Notify** colleagues > Request. Total days/hours shown before submit. [39946818139025, Upd 2026-07-08; 39946611148689]
- Users in Notify get an email **when the request is approved**. [39946818139025]
- Hourly leave types show unit "hours"; Custom lets the employee pick e.g. 9 AM to 1 PM; **a full day deducts 8 hours**. [39946769660689]
- Floater leave is applied the same way (choose Floater Leave in Available Leave Types). [39946632138641]
- Future-dated requests: 3 dots > Edit Leave (Update Leave) or Cancel Leave (reason > Confirm). [39946818139025]
- Leave Policy Explanation: Me > Leave > Leave Policy Explanation lists every leave type and its rules. [39946818139025]
- Balance history: Me > Leave > Leave Balances > View details > leave type > Balance history (Transaction date, Change, Balance). [39946842886545]
- Validation messages (Oct 2025): explicit reason shown when blocked (pending penalties, overlapping requests) and a **Cancel Penalty** button where applicable so the employee can clear it without admin. [41033097280145]

### Leave Application Rules (per leave type)
- **Half-day** and **Quarter-day** leave (quarter only if half enabled, per Unpaid). [39946786434961; 39946779391249]
- **Prior Notice Needed:** number of days notice; can be set for working days and total calendar days; can vary by leave length (e.g. 5 working days notice for 3+ days leave). [39946666429841; 39946779391249; stub 39946881290129]
- **Backdated leave:** "Limit backdated leave applications" > "Within __ days of leave"; optional "Before __ day of the month" / "Prevent applying back-dated leave before __ day" cutoff. Rules apply to everyone on the plan; **cannot be set per individual**. [39946617653649; 39946567306001]
- **Comment Required.** [39946786434961]
- **Joining Date Rule** (see Accrual). [39946786434961]

### Leave Application Restrictions
- **Self-application off:** "Prevent employees from viewing and applying for <type> on their own" (only admins/managers can apply). [39946532162193; stub 39946898767377]
- **Attachments mandatory if the leave request exceeds X days.** [39946655849489]
- **Advance applications:** limit how many days before the start date an application can be made. [39946699813137]
- **Leave combination restrictions:** prevent combining with selected other leave types. [39946786434961; 39946699813137]
- **Future accrual:** "Employee cannot request leave with future dated leave based on expected accrual" (untick to allow applying into the next calendar year). [39946590452753; 39946786434961]
- **"Leave cannot be used by employees in the same year they are accrued."** [39946656411025; stub 39946898778769]
- **Unpaid availability:** unpaid leave can be blocked while a balance remains in other specified types (e.g. Paid Leave). [39946779391249]
- **Manager override:** "Manager can override all the restrictions when requesting leave on behalf of the employee" (enable) or "Manager cannot override restrictions..." (disable). [39946533088273; 39946600671377; stub 39946922748945]

### Leave Usage Limits
- **Maximum consecutive days.** **Max days per month** ("Employee cannot avail more than X days of leave in a month"). **Mandatory gap** between two applications (e.g. 7 days). **Frequency**: how many times per month, year or tenure. [39946786434961; 39946699813137; 39946523814161]
- Use case: paternity leave (example 15 days) split into parts with the monthly limit and frequency. [39946523814161]

### Sandwich policy
- Leave Application > Sandwich Policy: "If applied leave is adjoining a holiday, the holiday is considered as leave"; "If applied leave is adjoining weekly off, weekly off is considered as leave"; "All days falling on or between the leave duration are considered as leave". Weekly-off option defines before / after / between. [39946699813137; 39946786434961; 39946524303889]
- Threshold: apply sandwich only when leave days reach a set number (enter "number of leave days that should not be exceeded"). [39946524303889]
- Half-day exception: dropdown "Ignore half-day leave" for weekly offs and holidays (half day before/after a holiday does not trigger sandwich). [39946694334609; stub 39946881271697]
- **Club Sandwich Policy Across Leave Types** (apply across different leave types, not just one). Available on Regular, Incident, Comp off (days), Unpaid. [39946786434961; 39946758577169; 39946779391249]

### Applying for next calendar year
- Two paths in the articles: untick "Employee cannot request leave with future dated leave based on expected accrual" (Leave Application Restrictions) [39946590452753]; or in Year-End Processing tick "Employees can apply for leave for the next calendar year" [39946813236753]. A third article names the carry-forward checkbox "Expiry date of any leave remains unchanged whether through previous carry forward or the expiry settings". [39946811648401]
- Only for leave types with carry forward; **not available** where the type resets or fully encashes; next-year applications are adjusted against the carry-forward limit. [39946811648401; 53551632375441; stub 39946881556497]
- If employees still cannot apply for next year, check the type's carry forward/accrual settings, else contact support. [39946692073745]

### Cross-calendar long leave (maternity)
- Common errors and fixes: insufficient balance (enable cross-year applicability for the leave), policy conflicts (old carryover/expiry rules), date range errors (duration limit or overlap with holidays), approval workflow gaps, payroll cutoff overlap. [39946791537297; stub 39946913165969]

### Applying on behalf
- Profile > Time > Leave > Request Leave > same overlay (dates, type, Full/Custom with halves, Note, Notify) > Request. [39946600671377; stub 39946897568529]

## 5. Approvals, edits and cancellation

### Approval chain
- Leave type > Update > Approval > Approval Chain: multiple levels by role or named person (e.g. L1 Reporting Manager, L2 = L2 Manager); +Add New Level. Level 2 acts only after Level 1. [39946668778001, Upd 2026-10-30; stub 39946876455057]
- **Auto-approve if approver is missing:** skips that level to the next. **The final level is never auto-approved**; if the final approver does not act, HR Manager or Global Admin must act. [39946668778001; 39946690486161; stub 39946920572561]
- **Skip step if no action taken in [X] days** per level: request waits X days then moves to next level. Docs do not confirm that a later-level approver is notified when the request is first raised. [52907189347089, Upd 2026-11-11]
- Notification and approval status are separate: missing an email does not mean a level was skipped. [39946668778001]
- Unpaid leave can be set to need no approval ("Approval Requirement" toggle). [39946779391249]
- **Email Digest:** approvers get a summary digest instead of one email per request. [39946786434961; 39946699813137]
- Global Admin who is also Department Head: no self-approval bypass; their own request lands in their own approval inbox if they are the configured approver (at L1 or L2) and must be approved manually. [50766514778001, Upd 2026-09-11]
- Who approved: Me > Leave > Summary > Leave History shows approver name and time. [39946829228305]

### Bulk and admin approvals
- Time Attend > Approvals > Leave tab: filters (Business Unit, Legal Entity, Department, Location, Employee ID/Number, date range), checkboxes, Approve/Reject with remarks. Employee Number column on all approval tables. [42526815934481, Upd 2026-01-05]
- Edit unapproved leave (admin): Approvals > Leave > 3 dots: Add comment, Change leave type, Change leave dates; or Approve/Reject. [39946661956753]

### Changing approved leave
- Profile > Time > Leave > Leave History > Options: **Change Leave Type** (new type + reason) or **Change Leave Dates** (new dates + reason). Allowed for Reporting Manager, Global Admin or HR Manager. [39946570879889; 39946687527185; stub 39946924357265]

### Cancellation and deletion
- Employee: Me > Leave > Pending Leave Requests > 3 dots > Cancel Leave (reason). Approved **future** leave: Leave History > Cancel Leave. [39946657366417; stub 39946880458513]
- Admin: Profile > Time > Leave > Leave History > Cancel Leave, or **Delete Leave** (removes it from Leave History and reports). Deleted requests visible only in "Employees Deleted Leave Requests (Support Login Only)" report. [39946657366417; 39946772266257]

## 6. Comp-off

### Configuration (Comp offs family)
- Yearly quota Days or Hours, or Unlimited.
- Requesting credits: allow employees to request comp-off; **request period** (days after the worked day within which to request); **maximum instances** per month/quarter/year; restrict to **non-working days** (weekends/holidays); **no comp-off without attendance** record; **managers can grant** comp-off credits to their team.
- Accrual restrictions: **expiry X days after credit**; attendance-based settings (cycle start date, weekly off/holiday considerations).
- Application (days unit): half day, prior notice, backdated limit, comment required, combination restriction, manager override, max consecutive days, frequency limits, sandwich. Hours unit: only prior notice, comment, backdated.
- Approval chain, auto-approve, email digest.
- YEP: reset all, or carry forward up to a limit (percentage or fixed hours/days).
- Src: 39946758577169 (Upd 2026-12-03); 53675523826577

### Employee request and admin cancel
- Me > Leave > Request Credit for Compensatory Off > select dates (half-day comp-off possible) > Note > optional files (jpg, png, doc, docx, pdf, up to 20 MB) > Confirm. [39946818139025; 39946524837649]
- Admin cancel an approved credit: Profile > Time > Leave > Compensatory Off Requests History > 3 dots > Cancel Request > reason > Confirm. [39946522447121]
- Managers see Pending Compensatory off Approvals in My Team > Leave > Leave Approvals. [39946766627857]

### Instant Comp-Off Credit (Jun 2026)
- Overtime request on weekend/holiday approved by manager > comp-off credit added instantly (no batch wait). If not visible: Me > Leave (or Apply Leave > Comp-Off) > **Fetch pending comp-off credits**; system recalculates work hours and approved OT; message "Comp-off credits fetched till {date time}...".
- Later attendance/holiday edits recall credit: if not used, balance reduced; if used with enough balance, adjusted; if insufficient, balance goes negative. Transaction text "Comp-off credit recalled due to adjustment on {date}". HR gets a warning before such edits.
- No duplicate credits; no credits for records before release.
- Src: 48024681611025 (Upd 2026-06-23)
- Comp-off credited after YEP is not reflected (year locked); workaround Carryover Import or Leave Balance Adjustment. [40465549904529]

## 7. Special leaves (maternity, paternity, floater, others)
- Maternity, paternity, birthday, anniversary, marriage handled as **Incident** leave types. [39946598356497]
- Paternity example: 15 days per year (taken within 15 days before or 6 months after childbirth per the article); split via monthly usage limit and frequency. [39946523814161]
- Maternity across calendar years needs cross-year applicability and long-duration support (see section 4). [39946791537297]
- Gender, marital status and age eligibility (section 1). [52860050401425]
- Bereavement and adoption appear as non-accrual types in the deputation article. [43782321978129]
- Floater leave: Incident family, configure Accrual, Leave Application, Approval, Probation, Notice Period; holidays can be marked floater in the holiday plan. [39946616007185; 39946632138641; 40486462300433]
- Leave Advance Policies (Payroll, May 2026): assign at Employee Job Details > Other (optional, default Not Set) or bulk via payroll import (latest import overwrites; Approved/Pending Payment/Paid requests unchanged); assigned policy auto-applied on approval and manual selection hidden; if none, admin picks per request (does not update profile); bulk approval with fallback policy; Assigned Policy filter/column. [47858908325009]
- GCC Duty Resumption (Oct 2026): formal return-to-work confirmation after extended leave for GCC orgs; on by default; attendance and payroll resume only from the confirmed date; gratuity uses that date; managers can confirm. [51706697784721; 51706682724881]

## 8. Holidays and floater/optional holidays
- Path: Time Attend > Shifts > Weekly Offs & Holidays > Holidays tab > +Add New Holiday Plan > name + **country** > pick from Keka's country holiday list > optionally mark holidays **optional or floater** > Continue.
- Add one by one: +Add Holiday > name, date, toggle optional/floater > tick. Bulk: list 3 dots > Import from Excel > template columns Name, Description, Date, Floater Leave > upload > match columns > preview > Continue.
- **Multiple holiday plans** for different groups (e.g. city or country).
- Assign: profile > Job > Employee Time Card > edit Holiday Calendar > Update. Employees see their holiday list on the dashboard.
- Src: 40486462300433 (Upd 2026-01-05); stub 39946887016977

## 9. Balance adjustments and imports

### Manual adjustment
- Time Attend > Leave > Leave Balance sub-tab > pencil "Edit Leave Balance" > set value (days or hours per setup) > Save; immediate. Also Profile > Leave Balance > Update Leave Balance (inline edits). Adjustment history shows **who, when and amount**. Employees see balance history at Me > Leave > View Details.
- Src: 39946790867729 (Upd 2026-11-23)

### Initial adjustments (switching to Keka mid-year)
- Time Attend > Leave > Initial Adjustments: **Import Consumed/Availed Leave Balance** (subtracts; extra mandatory column Leave Start Date) and **Import Carryover Balance** (adds).
- Template: Employee Number (mandatory), Name, Leave Start Date (consumed only), one column per leave type (optional). Upload > match columns > preview > Complete > Confirm. "Ignore Excel Columns" button not needed.
- A negative result means the leave was already consumed (e.g. 2 days CL taken pre-Keka shows -2).
- **Carryover import overwrites existing balances; it does not add to them.**
- Reports: Leave Carryover (Imported) and Leave Consumed (Imported) - Initial Adjustments.
- Src: 39946717558289; 39946800218257; 39946631679377; 39946621642897; 39946772266257

## 10. Leave encashment
- **Anytime during the year:** plan > leave type > Year End Processing > Encashment > "Leave encashment is allowed"; based on **fixed number** or **percentage** of balance; only when balance exceeds X days; how many days can be encashed; optional "Allowed before __th of the month". Regular leave also sets frequency, deadline, and whether managers can request on behalf. [39946515607953; 39946786434961]
- Employee: Me > Leave > Request Leave Encashment > eligible type > full balance or custom days > Request. Manager: My Team > Leave > Encashment Requests (Pending/Past, bulk approve/reject with comments). [39946751884689; 39946766627857]
- Encashment formula and policies live in **Payroll**; multiple policies allowed. Policies **cannot be assigned to a department automatically**; chosen per employee during YEP; bulk assignment works at legal-entity level. [40485810494481; 39946653628689; 53551348231569]
- Common formula given: Basic/365 or Gross/365 per day x days encashed. [39946569497361; 53551399847057]
- Probation and notice-period employees can each be made eligible for year-end encashment (separate switches). [39946786434961]
- **F&F:** leave encashment is auto-calculated during full and final settlement. Tax exemption article: least of (a) amount received, (b) 10 months' salary (Basic+DA+% commission), (c) average salary x leave credit in months, (d) government limit (Rs 3,00,000 from 2002-2022; the article states it changed in 2023 to "2500000", i.e. Rs 25 lakh). Worked formula: average Basic of last 10 months x encashed days / 30. [39946532602257, Upd 2026-09-16]
- Report: Year Around Leave Encashment Report (requests + approval status across the year). [39946623642257]

## 11. Carry forward, lapse and Year-End Processing (YEP)

### Carry forward options (per leave type, Year End Processing > Carry Forward)
- "What happens to the remaining leave balance at the end of the year?": **Reset to zero**, **Encash all**, **Carry forward all**, **Pay first, carry forward remaining**, **Carry forward first, then pay remaining** (enter days for partial options). [39946621400977; stubs 39946922709905, 39946869507729, 39946720786321]
- Negative balances carry forward under "Carry forward all"; to avoid, adjust manually during YEP. [39946562465937; 53551250038545]
- Policy changes for next year only after finalising current YEP. [39946560774161; 53551106470545]

### What YEP is
- Closes the leave year applying carry forward, lapse and encashment rules; keeps history. Runs per leave plan. [40777779754385; 40777859701777]
- Plans on "From employee joining date" have no YEP option: it runs automatically at each employee's anniversary; encashment needs a separate request. [53549500259601]
- "No year-end processes are available" = no active employees in that plan. [53549717495057]
- Reminder banners on Home, Attendance Dashboard and Leave Plans while YEP is pending; validations and disabled actions guard incorrect processing. **Preview Year-End Processing** available until December; final processing from December onward. [39946768176529, Upd 2026-10-23]

### Steps
- Prepare: Leave Balance Report check; update consumed leaves to last month; confirm encashment policy; ask employees to submit pending requests; do not move employees between plans; review YEP settings.
- Time Attend > Leave > Leave Plans > plan > Year End Processing > Begin Year End Process (or Start Year-End processing on Home).
- Step 1 **Pending Leave Requests**: approve/reject all (individually or bulk); mandatory before Next.
- Step 2 **Leave Balance Actions**: per employee available, encashed, carry-forward, expiring days; filter by type/search; Edit icon for Days Encashed / Days Carried Forward.
- Step 3 **Leave Encashment / Encashment Settings**: leave type, policy, auto-calculated amount (editable), payout month; change policy and month per employee or in bulk.
- **Finalize**; then View Processing Results. Report: Leave Year End Processing Report.
- Src: 39946768176529; 39946497166737; 39946691336337; 40485810494481; 39946643550481; stub 39946885264273

### Encashment timing and payroll link
- Payout month: current month + next three (four months) where payroll is not finalised; carry forward can be done now and encashment later. [39946542986513; 40485810494481; 53550971417873]
- Salary can be processed without YEP; encashment appears in the pay register only after YEP is finalised. [39946617876369; 53550858674833]
- December payroll already processed: finish YEP without rollback unless encashment must be in December payroll (then roll back payroll, add encashment, reprocess). [39946613297169]
- Delaying YEP to February is fine; encashment and carry forward stay pending; pick an unfinalised payroll month. [39946538074001]
- Changing payout month after YEP needs a YEP rollback, change payroll cycle for encashment, reprocess. [40777989825681]
- **An encashment policy is required to run YEP**; orgs without encashment create a placeholder policy (no payouts). [39946569240337; 53551416160913]

### Do's and Don'ts
- Do before YEP: verify balances, finalise payroll, review carry forward rules, lock previous-year data. Don't after starting: change leave policies or modify employee configurations (eligibility, role changes). [40483876015889, Upd 2026-11-23]
- Late YEP effects: wrong balances carried, outdated dashboards, wrong entitlements, failed or mismatched encashment payouts. [40778046626193]
- YEP must cover all employees including new joiners. [39946570955921; 53551692481425]

### Rollback and troubleshooting
- Rollback is via **Keka Support only**; whole plan/all employees; **no partial rollback** and no per-employee adjustment after YEP; data overridden during YEP cannot be retrieved. [41266018941969; 53550300748049; 53550395046161; 39946649002129; 39946615960465; 39946530602001]
- Reconfiguring a plan after YEP then rolling back can cause balance mismatch, carryover conflicts, accrual errors, payroll/report disruption, workflow loss. [39946821472785]
- Misconfigured carry forward/encashment: roll back, fix settings, reprocess; rollback recalculates all balances. [40773914340881]
- Rollback hurt an exited employee in F&F (lost PL): manually credit encashment, or extend last working date + reassign plan + import carryover, or adjust balance. [40776826850705]
- Carry forward missing after YEP: check expiry on carried leave, carry forward rules, effective dates, leave-type mapping; else Carryover Import or Support. [39946524817425; 53550222138001; 40781019939729; 40465549904529]
- After YEP employees cannot apply for the closed year (needs rollback). [39946662574865; 53551580874385]
- **Partial encashment payments through YEP not available.** [53550736443665]

## 12. LOP, penalties and payroll linkage
- **Penalisation policy** (attendance) deducts leave for late arrival, missed punches, short hours; leave deduction can be set to 0 for email-only late alerts. Late arrival by incidents or total late hours with grace period (Versions tab > edit). [39946817055761; 39946564973841]
- Penalties show in Leave History ("Requested By" = Penalisation Policy); admin Cancel Penalty with reason; manager bulk Cancel Penalty in My Team > Leave > Penalized Leave (filters department, location, leave type deducted). [39946561633425; 39946766627857; 39946662798737]
- Bulk Regularize & Cancel Penalties (Time Attend > Attendance Tracking): date range + status + employees > Regularise; **skips approval workflow**; marks "R". [39946784065681]
- **Employee change leave type for penalised days** (Nov-Dec 2026): Penalisation Policy > Basic Settings "Allow employees to change penalty leave type", with how many days back and a day-of-month cutoff. Employee: Me > Attendance (or Me > Leave > Leave History) > Change leave type > eligible type with balance + reason. Goes through the new type's approval chain; penalty stays until approved; rejected = unchanged; half-day paid against a full penalised day = half paid, half unpaid penalty. All leave rules (eligibility, notice, balance, attachments) still apply. [52946890818577; 53842961727249]
- Penalise even if biometric device is offline: Time Attend > Settings > Device Clocking checkbox. [39946789370641]
- **LOP threshold on working days** (Feb 2026, payroll): per salary component "not impacted by LOP up to X days" can exclude non-working days (weekends) using the work calendar; future runs only, no retro recalculation. [44622701912337]
- Approved leave/penalty changes "reflect for payroll"; unpaid leave is the LOP type. [52946890818577; 39946779391249]

## 13. Probation, notice period and exits
- Probation: application allowed after X days from joining; "Minimum __ days of leave is allowed during probation" (0 blocks leave); accrual options (section 3); YEP encashment for probationers. [39946588058897; 39946786434961; 39946699813137]
- Notice period: "Leave taken in notice period will extend by __ times for each leave availed" (untick to block leave in notice period); accrual during notice; "For employee leaving, leave are prorated based on their exiting date"; YEP encashment for notice-period staff. [39946542821265; 39946776063505; 39946786434961]
- Relieved employees: reports Leave Requests of Relieved Employees and Leave Balance of Relieved Employees (by plan and leave year). F&F auto-calculates encashment (section 10). [39946568698001; 39946532602257]

## 14. Employee and manager self-service (incl. Slack)
- Employee: section 4 flows plus comp-off request, encashment request, policy explanation, balance history, leave history with penalties and approver. [39946818139025; 39946662798737; stub 39946878755089]
- Manager (My Team > Leave): Direct vs Indirect Reports; department dropdown for department heads. **Leave Overview** (graphs, unplanned leave, no-leave takers, highest consumers, Leave Balance Available/Total). **Leave Approvals** (leave + comp-off, bulk). **Penalized Leave** (Add Comment, Change Leave Type, Cancel Penalty). **Past Leave Requests** (cancel, comment). **Encashment Requests**. **Reports** (Team Leave Requests, unplanned, balances, consumed; Reporting Tree Type, date range; Excel download). Feature visibility depends on org policy. [39946766627857; stub 39946743338129]
- L2 manager: My Team > Leave > Leave Overview > Indirect Reports; reports with Reporting Type = Indirect Reports. [39946594161169]
- Department head: department dropdown in My Team > Leave; reports with Reporting type = Department. [39946571148945]
- **Slack:** Global Admin installs Slack app (Apps); employee Me > Apps > Slack > Connect; `/clock-in`, `/clock-out`, "fetch my leave stats", `/apply-leave` (dates, type, note > Request Leave). [39946724410897]
- Mobile app: not covered by any article in this set.

## 15. Notifications and reminders
- **Leave Expiry Reminder Notification:** Global Settings > Communications > Event Triggers > Leave > Add New Event > Add Action Send Email > conditional criteria (e.g. 7 days before/after expiry, recipients, filters). Needs login enabled and registered employee. Troubleshoot: timing/recipients not set. [39946814142993; 39946811861009]
- Related attendance triggers: Employee Penalty Reminder Notification (1 reminder for buffer up to 3 days, 2 for 4-6, 4 for 7+); clock-in/out push (regular shifts only, active penalisation policy). [39946811861009]
- Notify field emails on approval; approver email digest; email vs approval status separate. [39946818139025; 39946786434961; 39946668778001]

## 16. Dashboard and reports

### Dashboard (Time Attend > Dashboard)
- Leave Summary: Today's Leave Stats by type with View Employees; Leave for Past Dates: Employees on Leave %, Average Leave Taken, Total Leave Balance, Unplanned Leave Taken. Leave Analytics leaderboards: Most Leave Taken, Unplanned Leave Taken, Leave Balance Available by department/location; filters BU/department/location; PNG/PDF export. [39946612283153; 39946614204561]
- Default display unit Days or Hours: Time Attend > Settings > General Settings. [39946719160721]

### Standard leave reports (Time Attend > Reports > Leave Reports)
- Employees Leave Requests (max **90 days** per run; advanced filters BU, department, location, leave type, status; Excel/PDF); Employees Hourly Leave Detailed Requests; Employees Unplanned Leave Requests; Leave Requests of Relieved Employees; Leave Balances of Employees (plan + leave year; Excel); Leave Balances of Relieved Employees; Leave Consumed (schedulable); Employees with Negative Leave Balance; Employees Compensatory Off Requests; Leave Carryover (Imported); Leave Consumed (Imported); Employees Leave Balance YTD (as of any date); Opening and Closing Leave Balances (within one leave year); Leave Accrued (custom range, Excel/PDF, schedule by email); **Leave - Exception Log (last 30 days only)**; Leave Year End Process Report; Leave/Compensatory-Off Expiry Report; Year Around Leave Encashment Report; Employees Deleted Leave Requests (**Support Login only**); Deputation Summary Report.
- Src: 39946772266257; 39946600922513; 39946568698001; 39946663179921; 39946655256977; 39946525606801; 39946690685457; 39946643550481; 39946719160721; 43782321978129
- Regularisation summary: Attendance Request Reports > Attendance Regularisation Summary. [39946687370769]

### Custom leave reports (Aug 2026)
- Reports > Leave Reports > Create Custom Report > Report Type > Data View (drag fields) > Filter & Grouping > name, description, category > Save. Fields include employee info, type, balance, requests, approval status, duration, comp-off, accrual/consumption, encashment and carry-forward. [49584202724369; 49584233242129; 49584214770961 (duplicates)]

## 17. Roles and permissions
- Global Admin and HR Manager act on stuck final-level approvals; Reporting Manager, Global Admin, HR Manager can change type/dates of approved leave. [39946668778001; 39946570879889]
- Admins with Time & Attendance settings access / permission to configure Leave Plans configure plans and age rules. [39946636706193; 52860050401425]
- Deputation pause/resume needs **Update Employee Job Info** privilege. [43782321978129]
- Department heads and L2 managers get department/indirect views; Global Admin role does not bypass approval. [39946571148945; 39946594161169; 50766514778001]
- Some operations need Keka Support: accrual recalculation after accrual changes, YEP rollback, deleted-requests report. [39946524684305; 41266018941969; 39946772266257]

## 18. Release notes 2025-2026 (leave related)
- Oct 2025: clear leave application validation messages + self-service Cancel Penalty. [41033097280145]
- Dec 2025 (Upd dates): hours-based accrual, uneven accruals, enhanced expiry, proactive leave expiry reminders, next-year application, Slack. [39946827847313; 39946666968465; 39946752097041; 39946811861009; 39946811648401; 39946724410897]
- Jan 2026: bulk approvals filters and Employee Number column. [42526815934481]
- Jan-Feb 2026: Deputation Leave Management. [44257093387025; 43782321978129]
- Feb 2026: LOP threshold on working days only. [44622701912337]
- May 2026: Leave Advance Policy employee assignment and auto-selection. [47858908325009]
- Jun 2026: Instant Comp-Off Credit. [48024681611025]
- Aug 2026: Custom Leave Reports. [49584202724369]
- Sep 2026: Global Admin + Department Head approval clarification. [50766514778001]
- Oct 2026: GCC Duty Resumption. [51706697784721]
- Nov 2026: Age-based leave eligibility; skip approval step after X days; employee change leave type for penalised days; balance adjustment history on profile. [52860050401425; 52907189347089; 52946890818577; 39946790867729]
- Dec 2026: comp-off config path, change-penalty-leave-type how-to. [53675523826577; 53842961727249]

## 19. Gaps and not possible list (from Keka's own help centre)
- Leave calendar year of a plan cannot be changed after creation; switching Jan-Dec to Apr-Mar or calendar to financial year needs a new plan and loses existing leave data on move. [39946542199825; 40771908339857]
- Leave module cannot be switched off per employee while keeping portal access (only by not assigning a plan). [39946723099281]
- Leave application rules cannot be set per individual (plan level only). [39946617653649]
- Leave plan cannot be deleted while Default or while any active or relieved employee is on it. [39946587252497]
- Encashment policy cannot be auto-assigned by department. [39946653628689]
- YEP: no partial run for some employees, no per-employee rollback or post-YEP adjustment, rollback only via Support, overridden data unrecoverable, no partial encashment payments, encashment policy mandatory even if unused, no applications for a closed year. [39946562310545; 53550395046161; 39946530602001; 53550300748049; 53550736443665; 53551416160913; 39946662574865]
- Comp-off credited after YEP not reflected. [40465549904529]
- Next-year leave application not available for types that reset or fully encash. [39946811648401]
- Uneven accrual incompatible with joining proration, exit proration (date range), tenure accrual, joining-date calendars; can over-credit. [39946666968465]
- Changes to accrual need Support recalculation. [39946524684305]
- Carryover import overwrites instead of adding. [39946621642897]
- Employees Leave Requests report max 90 days per run; exception log only last 30 days. [39946600922513; 39946772266257]
- Final approval level is never auto-approved. [39946668778001]
- Deputation: no sequential deputations (Phase 1), manual handling for exits during deputation, one frozen plan per employee. [43782321978129]
- Instant comp-off: no credits for records before release. [48024681611025]
- Clock-in/out reminders not for flexible or auto-assigned shifts. [39946811861009]

**Stub articles (title only or "click here" pointer, no content):** Admin Actions: 39946720786321, 39946923800721, 39946887016977, 39946922748945, 39946909744273, 39946921293841, 39946885264273, 39946887175697, 39946922709905. Employee Actions: 39946878755089. FAQs > Leave & Attendance: 39946924357265, 39946881271697, 39946881556497, 39946897568529, 39946880458513, 39946902718481, 39946876455057, 39946920572561, 39946898778769, 39946881290129, 39946898729873, 39946898767377, 39946907308177, 39946907502097, 39946881254289, 39946913181585, 39946884624273, 39946913165969, 39946869507729. Manager Actions: 39946743338129. Leave FAQs: 39946751697297 (pointer page).

## 20. What Keka's product page claims [marketing]
- Multiple leave policies per employee group, custom leave types (paid or unpaid) with their own rules, and approval workflows. [marketing]
- Shared leave calendar; leave types feed payroll salary computation. [marketing]
- Managers approve or reject from the Keka inbox, including bulk approve/reject, and from the mobile app; employees apply and track balances on mobile. [marketing]
- Slack and MS Teams integration; Google Calendar auto-updated for out-of-office days. [marketing]
- Claims GCC-country leave compliance (sick and annual leave payouts). [marketing]
- The page does not mention accrual, comp-off, holiday calendars or leave reports.

## Things Keka does that a small/mid Indian company would care about
- One leave plan holds all leave types with its own calendar year (Jan-Dec, Apr-Mar or joining-date anniversary); plans clone easily and assign in bulk via Excel.
- Typical Indian leave rules are all settings, not custom work: sandwich rule (with half-day exception and threshold), prior notice, backdated limits with a monthly cutoff, max consecutive days, monthly cap, gap between leaves, attachments after X days, no combining with other types, probation and notice-period rules.
- Probation handling: no leave or limited days in probation, accrual from X days after joining, first-month proration by joining date, auto switch to full quota on confirmation.
- Notice-period rule that extends the notice period for leave taken, and leave proration on exit.
- Comp-off with request window, non-working-day restriction, attendance check, expiry, and instant credit after overtime approval.
- Floater/optional holidays inside country holiday lists, multiple holiday plans by location, Excel import.
- Half-day, quarter-day and hourly leave (8 hours = 1 day).
- Attendance penalties that deduct leave, with employee self-service to swap the leave type or cancel penalties, and LOP thresholds counted on working days.
- Year-end processing in three steps (pending requests, balance actions, encashment) with preview, carry forward/encash/lapse options including split pay-then-carry, and encashment payout in any of the next four unfinalised payroll months.
- Leave encashment tied to payroll formulas (Basic/365 or Gross/365 common), anytime-in-year encashment requests, auto-calculation in F&F, and a help article on the encashment tax exemption.
- Mid-year migration support: import consumed and carryover balances by employee number.
- Manager and department-head views of direct and indirect reports, bulk approvals, multi-level approval with auto-approve when an approver is missing and skip-after-X-days.
- About 20 standard leave reports plus custom report builder; dashboard of unplanned leave and balances by department.
- Leave expiry reminder emails and Slack commands to apply leave and check balance.
- Gender, marital status and age eligibility on leave types (e.g. maternity limited to female employees).
