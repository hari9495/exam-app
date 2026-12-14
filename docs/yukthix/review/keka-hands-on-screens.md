# Keka hands-on: screens to look at (Step 2)

Prepared 14 Dec 2026 from the gaps in leave-feature-matrix.md, attendance-feature-matrix.md, payroll-feature-matrix.md and people-feature-matrix.md.

## Ground rules (read first)
- **You sign in yourself,** in your own Chrome with the Claude extension. Never in the Claude pane. I never type passwords or codes.
- **Screens and settings only.** We never copy, save or screenshot employee names, salaries, PAN, Aadhaar, bank details or any personal data. If a screen shows people, I note only the layout and the options, and I scroll past or skip personal rows.
- **Look, don't change.** We don't save, submit, approve or delete anything. We open forms only to see their fields, then press Cancel.
- **Your login may be an employee login** (your employer's company). If so, most admin screens won't show. Do Part A (employee screens) first; Parts B to D need an admin or HR role. If you don't have one, we stop after Part A and use the Zoho trial for the admin side.
- **Time:** Part A about 10 minutes; Parts B to D about 30 to 40 minutes if you are an admin.

## Part A: employee screens (any login)
| # | Where in Keka | What we want to see | Our table row |
|---|---|---|---|
| A1 | Me > Leave > Request Leave | Quarter-day and hourly options, how sandwich days are shown, attachment prompt after N days | Leave 27, 28, 30, 35 |
| A2 | Me > Leave > Leave History (one past request) | Can you change dates or type of an approved leave, or only cancel | Leave 44 |
| A3 | Me > Attendance > Attendance Log | How a missing punch, late mark and penalty are shown; the regularise / partial-day request form and its limits text | Attendance 31-33, 38, 74 |
| A4 | Me > Attendance > shift / weekly-off change request (if present) | Fields, notice rule, limit per month | Attendance 67 |
| A5 | Inbox (the notifications list) | Leave or comp-off expiry reminder, clock-in reminder, penalty reminder wording | Leave 68, Attendance 52, 72 |
| A6 | My Finances > My Pay > Pay Slips | Payslip layout, password on the PDF, languages | Payroll 47, 79 |
| A7 | My Finances > Manage Tax | HRA screen: does it ask for the city and decide "metro" itself (8 cities)? Loan perquisite shown? | Payroll 42, 76 |
| A8 | Phone app (if you use it) | Selfie punch, face liveness, geofence messages | Attendance 3, 4 |

## Part B: Leave admin (HR / admin login)
| # | Where in Keka | What we want to see | Our table row |
|---|---|---|---|
| B1 | Time Attend > Leave > Leave Types (open one type) | Age limits, gender/marital limits, reasons list | Leave 3 |
| B2 | Time Attend > Leave > Leave Plans > a plan > Configuration > a type > View | Accrual choices: quarterly / half-yearly, by days worked, joining cut-off day; carry-forward expiry; sandwich "only above N days"; backdated limit; certificate after N days | Leave 8, 10, 11, 17, 30, 32, 35 |
| B3 | Time Attend > Leave > Initial Adjustments | Opening-balance import: the template columns | Leave 59 |
| B4 | Time Attend > Attendance Tracking > Penalization Policy | How a penalty takes leave first, then LOP; order of leave types | Leave 52, Attendance 70 |
| B5 | Time Attend > Reports > Leave Reports > Create Custom Report | What fields and filters the builder offers | Leave 64 |
| B6 | Global Settings > Communications > Event Triggers > Leave | Which leave reminders exist and their timing | Leave 68 |

## Part C: Attendance admin
| # | Where in Keka | What we want to see | Our table row |
|---|---|---|---|
| C1 | Time Attend > Attendance Tracking > Time Tracking Policy (open one) | Capture options: web, phone, selfie, geo, IP, Wi-Fi, device binding; punch window around shift | Attendance 3, 8, 9, 64 |
| C2 | Same > Penalization Policy (open one) | Late, early-out, short-hours, missing-punch rules; weekly off between absences | Attendance 31, 32, 69-71 |
| C3 | Time Attend > Settings (attendance cycle) | Cycle other than the calendar month (e.g. 26th to 25th) | Attendance 81 |
| C4 | Shifts & Weekly Offs > Shifts (open one shift) | Auto shift detection, more than two shifts a day | Attendance 20, 66 |
| C5 | Shifts > Shift Allowance (Code and Policy) | How the allowance is set: per shift, by clock-in time, by hours | Attendance 65 |
| C6 | Shift & Weekly Off Assignments > Import | Roster import template and codes | Attendance 68 |
| C7 | Time Attend > Overtime > Policies (open one) | Daily vs weekly OT, rounding choices, consent, comp-off from OT | Attendance 78-80, Leave 25 |
| C8 | Attendance device / biometric settings | Device list, employee device-ID mapping, sync health alerts, named brands | Attendance 12, 13, 59, 60 |

## Part D: Payroll admin
| # | Where in Keka | What we want to see | Our table row |
|---|---|---|---|
| D1 | Payroll > Settings > Pay Groups > Configure > Contributions | PF: September 2026 split, EDLI ceiling and admin charges shown; employer share inside or outside CTC | Payroll 64, 65, 67 |
| D2 | Payroll > Settings > Taxes and Deductions | Employer NPS limit by regime; perquisite types and car values | Payroll 36, 75, 76 |
| D3 | Payroll > Run Payroll (the six step tiles, current month) | The run steps, approvals, lock and undo; just look, don't run | Payroll 14 |
| D4 | Run Payroll > Payroll Outcome > Manage Payments | Bank file formats, penny drop, payout options | Payroll 50, 69 |
| D5 | Payroll Admin > Accounting > Integrations | Zoho Books and Tally: live sync or file | Payroll 53 |
| D6 | Payroll > Reports > Statutory / Form 16 area | How Form 16 (Form 130) is signed and released | Payroll 63 |

## After the session
I write what we saw into the four tables (marking those cells "seen in product, 2026-12") and bring you any new gaps as questions.

---

## Session 1 results (14 Dec 2026): what we saw
The login was an **employee + manager** login (Me, Inbox, My Team, My Finances, Org, Engage, Helpdesk, Performance, Project). It has no admin menus (no Time Attend settings, no Payroll settings), so Parts B to D could not be done. No form was sent, nothing was changed, and no personal data was written down. The team screens list colleagues by name, so we only noted their layout and stopped there.

| # | Screen | What we saw | Meaning for our tables |
|---|---|---|---|
| S1 | Me > Leave > Request Leave | One panel: From / To with a live day count, leave type list showing the balance next to each type ("4 days available", "Infinite balance" for LOP, "Not Available" when nil), Note, Notify (pick colleagues). The date picker did not accept automated clicks, so half-day, sandwich and attachment prompts were not seen. | Leave 27, 28, 30, 35 still from help articles. Idea: show the balance inside the type picker. |
| S2 | Me > Leave > Summary | Links: Request Credit for Compensatory Off, Comp Off Requests History, Leave Policy Explanation Document (a file the company uploads; opening it is a download, skipped). Balance cards show Available, Consumed, Accrued so far, Annual quota. | Policy document per leave plan is a cheap, useful idea. |
| S3 | Request Credit for Compensatory Off | Employee picks the worked date(s), a "Request half day" tick, a note and file upload, then Confirm. Employee-raised, not created from OT. | We already have half-day comp-off (time/leave-v2.service.ts:175) and comp-off from OT (time/overtime.service.ts:200). |
| S4 | Me > Attendance > Attendance Policy > Penalisation Policy | Four rule groups shown to the employee in plain words: No Attendance, Late Arrival, Work Hours, Missing Swipes, each "no penalty" here, with an effective date. | Confirms rows Attendance 31, 69, 32 (Keka has all four penalty groups). Idea: show each person their own rules in plain words. |
| S5 | Attendance Policy > Time tracking policy | Plain-word list: capture by biometric plus web clock-in (browser only); WFH: 36 days a year, not on weekly offs, full or half day, must clock in during WFH or be penalised, request up to 1 month back **until the 25th of the current month**, approval needed; OD: full day only, not on weekly offs; regularisation up to 1 month back until the last day of the current month, approval needed. | Keka uses a **yearly** WFH quota and a **month cut-off day** for back-dated requests. We have a monthly WFH limit (settings-registry.ts:686) and day-count windows (on_duty.back_days :694). Fits answers 3262 and 3268 (cycle start day, how-far-back setting). |
| S6 | My Finances > Manage Tax > Declaration | Separate windows: Investment Declaration (yearly window plus a monthly window "1st to 24th of every month"), Proof Submission (its own window). Tabs: My Declarations, 1.5 Lac Deductions, Other Deductions, Tax Saving Allowances, House Property, Income & TDS/TCS from other sources. A banner says which regime the tax uses. Allowances listed only if the salary has them (this one: LTA only, shown as section **10(5)**, the old Act's number, for tax year 2026-27). | Payroll 76: Keka's employee screen still uses old section numbers. HRA and the 8-city rule could not be checked (no HRA in this salary). Declaration window with a monthly cut-off day is worth checking against ours. |
| S7 | My Team > Attendance tabs | Attendance Approvals, OT Request Approvals, Regularize & Cancel Penalties, Shift & Weekly Off Approvals (shift changes, shift assignments, weekly-off assignments), Efforts/Punctuality, **Negligence**, Employee Assignments, Reports. | Confirms Attendance 67 (shift and weekly-off change requests go to the manager). |
| S8 | My Team > Attendance > Negligence | Three manager widgets: Late Arrivals (the most-late people plus average, minimum and maximum number late), Least Hours Worked, Frequent Breaks (average, least and most break time). | A manager "punctuality" view; fits answer 3264 (manager late digest). |
| S9 | My Team > Leave | Leave Overview, Leave Approvals, **Penalized Leave**, Past Leave Requests, **Encashment Requests**, Reports. | Confirms Leave 52 (penalties taken from leave show as their own list) and that encashment is a request the manager approves. |

**Next:** the admin side (Parts B to D) needs an admin login. Plan: the 15-day Zoho trial, where you are the admin.
