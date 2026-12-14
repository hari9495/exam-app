# Keka: Payroll (India), deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins or forms were used.

## Method and sources
- **Help centre.** The pages at help.keka.com sit behind a Zendesk sign-in or a Cloudflare 403. The public Zendesk Help Center API (`https://help.keka.com/api/v2/help_center/en-us/articles.json`) does work. It returned all **2,435 articles in 278 sections** as of 14 Dec 2026.
  - **458 articles were in scope** and all of them were read. They cover:
    - Payroll sections: Payroll setup & processing, Run Payroll, Employee Salary Management, Payslip Management, Loans & Advances, Managing perks and component claims, Expense Management, Analytics and Reports, Statutory Compliances, Income Tax (incl. Form 24Q year-end support);
    - all Payroll FAQs sub-sections (setup & processing, run payroll, salary management, payslips, salary payment automation, statutory, income tax incl. Form 16 and Form 24Q FAQs, loans, perks and claims, expenses, Full and Final, reports);
    - payroll-related Feature updates from 2025 and 2026;
    - the employee guide for Payroll & Expense, the Mobile app Payroll page, Troubleshooting (payroll/technical);
    - the Video Academy Payroll pages (most are stubs that only embed a video).
  - **Out of scope:** the US Payroll and AE (UAE) Payroll sections. A few US- or Gulf-only release notes that sat in general sections are kept but labelled.
  - Each bullet group cites its source. A bare number such as `39946630255761` is a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`.
  - "Upd" is the date the article was last updated, not the release date.
  - Statutory numbers (PF ceiling, PT slabs, limits) are copied as Keka's articles state them and were not checked against official sources.
- **[marketing]** marks a keka.com product page (https://www.keka.com/payroll-software). These are vendor claims that I did not verify.

## Quick map of the Payroll module
### Setup, run, salary, payslips, payments
- Payroll > Run Payroll: FY month bar (Completed / Current / Upcoming); six step tiles: (1) Leave, Attendance & Daily Wages, (2) New Joinees & Exits, (3) Bonus, Salary Revisions & Overtime, (4) Reimbursements, Ad-hoc payments, Deductions, (5) Salary on Hold & Arrears, (6) Overrides (PT, ESI, TDS, LWF). Also: Review All Employees (Net Salary Review, Unprocessed Salaries), Preview Run / Process Payroll, Lock Payroll (or Lock & Send for Approval), three-dot menu > Rollback Payroll, Skip using Keka this month > Import Payroll Data, Run Off-Cycle Payroll, Revise Pay (mid-cycle revision).
- Payroll > Run Payroll > Payroll Outcome: Manage Payslip and F&F Statements (tabs Regular Payroll / Off-Cycle Payroll / F&F statements), Manage Payments (Employee Payables, Download, Split Batch, payroll-type dropdown).
- Payroll > Payroll Admin > Operations:
  - Payroll Imports: Import Salaries with Effective Date, Import Bonuses with Payout Date, Import Financial Information, Import Investment Declaration, Import Pay Group Assignment (plus current and previous salaries during setup).
  - Payroll Status, Tax Regime & Financial Details: Payroll Status (Import Payroll Status), Employee Pay Group Details (history icon, Update), Employee Remuneration Details, Employee PAN Info, Employees' Statutory Info (Import in Bulk), Employees' Salary Payment Mode & Bank Account Details / Bank Verification.
  - Overrides (Salary Components / Contributions / TDS): Employees' Salary Component Override (Import Component Overrides), TDS Override (Import TDS Overrides), PF Override - Employer and Employee Share.
  - Reimbursable Component Claims (Manual Override): Import Employee Claims.
- Payroll > Payroll Admin > Accounting: Integrations (Zoho Books, Tally), Journal Vouchers, Archives.
- Payroll > Settings: Components (Recurring Components, Ad-hoc Components), Pay Groups (Configure: Pay Schedule, Contributions, Taxes and Deductions, Salary Components, Salary Structure(s) - Range Based / Custom Salary / Daily Wage / Hourly, Other Settings - Payslip Settings, Miscellaneous Settings), Earnings & Deductions (US-style list), Notice Period Buyout, Leave Encashment, Approval Workflow.
- Payroll > Reports > Salary Reports: Payroll Run Reports, Current Regular Salary, Audit Reports > Employee Finance Audit Report, Scheduled Reports, Create Custom Report.
- Employee profile > Finances: Summary (Setup Now, Payment Information, PAN Information, Statutory Information), Pay (Salary, Salary Timeline, Revise Salary, three dots > Change Remuneration / Edit Salary), Manage Tax > Previous Income (Past Actions audit icon).
- Employee self-service: My Finances > My Pay > Pay Slips; My Finances > Manage Tax > Previous Income.
- Org > Exits > Exit Process > Exits in Progress / Exited Employees > Manage > Finances (Review & Finalise, Add Additional Settlement, send F&F statement).
- Org > Org Structure > Legal Entities > Registration Information (logo used on payslips).
- Keka Setup dashboard > Payroll Setup (self-onboarding).

### Loans, perks and claims, expenses, F&F, reports, self-service
- Payroll > Loans > Outstanding Loans / Cleared Loans / Loan Requests (+Add New Loan, Import New Loans, View > Change Term or Override Loan) [39946757543441, 39946657321617]
- Payroll > Loans > Policies & Settings > Loan Categories / Loan Policies (policy > Loan Categories tab > Setup Rules; Employees tab) [39946742065425]
- Employee profile > Job > Other > Loan Policy / Leave Advance Policy (edit pencil) [39946712114321, 47909086173713]
- Employee profile > Finances > Loans > Loan Summary > + Add New Loan [39946659907601]
- Payroll > Payroll admin > Payroll Imports > Import Leave Advance Assignment; Payroll Admin > Operations > Payroll Imports > Import Bonuses with Payout Date; Operations > Overrides (Salary Components/Contributions/TDS) > Bulk Delete Bonus [47909086173713, 39946536777873, 39946663553809]
- Payroll > Benefits > Perks (Perks sub-tab, Employee Assignment tab, Bulk Assign Perk) [39946757222289, 39946713478929]
- Payroll > Approval > Component Claims (Pending / Approved / Rejected) [39946699094417]
- Payroll > Settings > Pay Groups > Configure > Salary Components > Recurring / Ad-hoc Components (FBP flag, outside annual salary, pay outside regular salary) [39946665439249, 39946692241553, 39946523835281]
- Payroll > Settings > Components > Ad hoc Components (Add Adhoc Allowance, Add Bonus) [39946569613457, 39946536777873]
- Payroll > Settings > Pay Group > Configure > Other Settings > Miscellaneous Settings (bonus tax, separate bonus statement, Customize Pay Register) / Payslip Settings [39946623256593, 39946721353361, 44257945137169]
- Payroll > Settings > Leave Encashment; Payroll > Settings > Notice Period Buyout; Payroll > Settings > Approval Workflow [39946525441553, 39946625068945, 39946720810641]
- Payroll > Run Payroll > Bonus, Salary Revisions & Overtime; Reimbursement, ad hoc payment, deduction; View Pay Register [39946530361105, 39946569613457, 39946692097937]
- Org > Exits > Exit Process > Exits in Progress > Manage > Finances > Review & Finalise (Leave, Others: Gratuity / One-time payments / One-time Deductions / Any other settlement; Page 2 Finalise > Payable Summary > Manage; Download F&F Statement) [39946616766993, 39946614969873, 39946498257809]
- Exit > Import > Exit Import (backdated LWD) [50941349030673]
- Payroll > Reports > Salary Reports (Payroll Reports, Payroll Run Reports, Income Tax Reports, Loan Reports, PF Statutory Forms, YTD Reports, Component Claim Reports, Full and Final Settlement Reports); Compliance Reports > Compliance States/Acts; Create Custom Report [39946740064913, 49941067506833]
- Payroll > Payroll Analytics > Employee Competitiveness / Budget Estimation / Saved Budgets Reports / Geographical Differentials / Compensation Cost comparison [39946630066193, 39946750081937, 39946721899665, 39946698983185]
- Payroll Admin > Accounting > Integrations > Account Mapping (Tally / Zoho Books / Xero-GCC) [39946816886033]
- Payroll > Payroll Admin > Payroll Status (select employee > Disable Payroll); Payroll Admin > Operations > Employee Pay Group Details / Pay status [50943722901777, 39946775622289]
- Employee: My Finances > Summary; My Pay > My Salary / Pay Slips / Income Tax / Flexible Benefit Plan; Manage Tax > My Declarations; Reimbursements > Component Claim; Loans > Apply New Loan / Loan Request [39946862789265, 39946840634769, 39946660095761, 39946864914577, 39946832926993]
- Employee: Me > Expenses & Travel > Pending Expenses (+ Add an Expense, Create Expense Claim, Request Advance, download claim form) [39946848733329, 39946850579985, 39946846350865]
- Org > Expense & Travel > Expenses > Pending Approvals (change payment mode on approve) [39946617203729]
- Mobile: Finances tab > Salary (My pay, Manage Tax) / Expenses (Add/Claim, Pending, Past claims) [39946819443345]
- Perform > Review cycle > Salary & promotion tab [39946861817489]

### Statutory and income tax
- **Payroll > Settings > Pay Groups > Configure (pay group):** tabs used for part C are Contributions (Update PF / ESI / LWF Settings, View Settings), Filing Details (Income Tax, PF, ESI, LWF, PT), Taxes and Deductions > Income Tax (Update IT Declaration Due Date, Update Tax Regime, Update Visibility of Investment Deductions), Salary Structures (Range Based / Custom; "Configure PF, ESI and TDS for this structure"), Other Settings > Miscellaneous Settings (HRA Declarations), Pay Schedule.
- **Payroll > Settings > Components:** tax exemption flags (old and new regime), Earning Section 17(1)/17(3), "Paid outside the annual salary" > "Include this component in Tax computations".
- **Payroll > Payroll Admin > Operations:** Income Tax Declarations card (Income Tax Declarations Approvals; Manage IT Declaration Due Date on Employee Level; Manage Proof Submission Due Date on Employee Level); Payroll Status, Tax Regime & Financial Details (Income Tax Regime of Employees; Employees' Statutory Info); Overrides (Salary Components / Contributions / TDS): PF Override (Employer and Employee Share, incl. VPF), ESI Deduction Override, LWF Override, PT Deductions Override, TDS Override; Payroll Imports (Import Investment Declaration; Import Financial Information).
- **Payroll > Payroll Admin > TDS Management (24Q & 26Q)** (also labelled "Income Tax & TDS Management (Form 24Q)"): Legal Entity, Financial Year, Quarter Q1-Q4; TDS & Challans tab; Manage (challans); Generate Return Files; Generation History; Mark as Filed.
- **Payroll > Payroll Admin > Form 16** (one FAQ calls it "Form 130 (formerly Form 16)"): Upload Form 16 (Part A ZIP, Part B ZIP, Annexure, Form 12BA); link to Keka Document Signer app.
- **Payroll > Run Payroll > (month) > Override (PT, ESI, TDS, LWF):** current-month statutory overrides; Provident Fund section shows the PF summary after the run.
- **Payroll > Reports > Salary Reports:** Income Tax Reports > Monthly Income Tax Statement; ESI Statutory Forms > ESI Monthly Return (Electronic).
- **Employee profile > Finances:** Summary > Statutory Information (PF/EPS, ESI, PT, LWF, ABRY); Pay > Income Tax (computation); Manage Tax > Declarations (status cards for IT Declaration and Proof Submission, Monthly Tax Deduction Details), Previous Income, Form 12BB.
- **Employee self-service: My Finances > Manage Tax:** Declaration (My Declarations, 1.5 Lac Deductions, Other Deductions, Tax Saving Allowances, House Property, Income From Other Sources), Forms / Form 12BB, Tax Filing, Tax Saving Investment. **My Finances > My Pay > My Salary / Income Tax:** Income Tax Computation, regime switch, download.
- **Org > Exits > Exit Process > Exits in Progress / Exited Employees > Manage > Finances > Review & Finalise:** Leave Encashment "Exclude from exemptions", Gratuity, Others > Contribution Overrides (ESI, LWF), Resettlement screen (PT Tax Override).
- **Org > Org Structure > Legal Entities > Authorized Signatories.**
- **Global Settings > Communications > Event Triggers > Payroll:** Declaration Cutoff Reminder, Declaration Proof Cutoff Reminder.

---

## 1. Payroll setup: pay groups, pay schedule and settings

### Self-onboarding: four setup steps
- Path: Keka Setup dashboard > Payroll Setup. Four steps: (1) pay schedule, (2) contributions and deductions, (3) salary structure, (4) declaration and proof submission dates. Each step shows Complete when saved.
- Pay schedule: choose payroll start date. To upload past payroll data (for example 2023), pick a start date in that year. Set pay schedule end date; guidance is the last day of each month.
- Contributions: toggle PF, ESI, LWF, PT (info icon shows calculation details). For each enabled item enter filing details: Registration Number (Est ID), Registration Date, Signatory (optional). Save & Close, then Save.
- Salary structure: default salary ranges are suggested: 0 - Rs 6,00,000 (Class A), Rs 6,00,001 - 12,00,000 (Class B), Rs 12,00,001 - 25,00,000 (Class C), Rs 25,00,001+ (Class D). Add, edit or delete ranges. You cannot change the minimum value of a range. Deleting a range merges it into the next one and reassigns employees; a Confirm prompt appears.
- Salary Preview: enter a sample annual salary (for example Rs 5,00,000) > View Breakup to see earnings and deductions.
- Only earning or deduction components can be created in this wizard. FBP and reimbursable components are added later in advanced settings.
- Payroll imports after setup: current salaries, previous salaries (up to 7 years, for tax and continuity), financial information (PAN, bank, PF numbers), investment declarations. These can be added later.
- The legal entity is chosen when the pay group is created and cannot be changed afterwards. It drives compliance, tax and statutory setup.
- Src: 39946782076177 (Upd 2025-12-21), 39946630038673 (Upd 2026-11-17)

### Pay groups (what they are, moving employees)
- A pay group groups employees by pay cycle dates, pay frequency, employee type (also business unit / legal entity). Multiple pay groups per legal entity allowed. Linking a legal entity to a pay group limits the payroll admin's scope.
- Every new employee is automatically assigned a default pay group; any pay group can be set as the default.
- Move one employee: Payroll > Payroll Admin > Operations > Payroll Status, Tax Regime & Financial Details > Employee Pay Group Details > pick current pay group > Update. Wizard tabs: New Pay Group (group + effective month) > Request Amount (approve/reject outstanding claims and loan requests) > Due Adjustment (LOP arrears: pay via payroll or mark as paid) > New Salary Structure (range-based auto-assigned by CTC, custom structure, new CTC as amount or % increase, optional Add Bonus) > Summary > Update Pay Group.
- Effects of a pay group change: all future salary revisions are deleted and must be re-entered; PT, ESI and TDS overrides set for future months are removed. If the legal entity changes, two Form 16s are generated, and the employee does not appear in Form 24Q of either pay group for the relevant period.
- Lock: the change is blocked once payroll is processed for the movement month or the following month. You must roll back payroll for both months first.
- History: Employee Paygroup Details > history icon shows a log of all pay group changes. Changes from internal transfers also show in Assignment history.
- Bulk reassign: Payroll Imports > Import Pay Group Assignment > download template (All Employees or filtered group; has Employee Number, Employee Name, Pay Group Name dropdown) > upload > Match Columns > Preview Data > Complete. Only for new employees or those with no processed payroll. Reassigning this way deletes all payroll data for the employee; salary and statutory details (PF and ESI establishment IDs) must be re-entered.
- Src: 39946533242257, 39946685749137, 39946839682065, 39946570785681, 39946720034449 (Upd 2025-12-18 to 2026-01-02)

### Pay schedule, pay days and attendance cut-off
- Path: Payroll > Settings > Pay Groups > Configure > Pay Schedule > three dots > Update Settings. Fields: Start Month, Payroll Cycle End Date.
- Start month and end date are fully editable only for new pay groups. Once payroll has run, you may not be able to change them.
- Recurring cycle dates must exist in every month, so 29th / 30th (and in some cases 28th) are not offered. Suggested alternative: a cycle like 27th to 27th. Changing the schedule changes later payroll periods; avoid unless needed. Note: article 50940843159313 has a title about backdated last working day but the body is about pay schedule dates.
- Pay Days in a Month: fixed value between 20 and 31, or Actual Days (calendar days). With a fixed value (for example 30), mid-month joiners/leavers get decimal payable days, for example 20.32/30.
- Payable days = worked days + paid leave + holidays + weekends (weekends/holidays can be included or excluded).
- Attendance cut-off: Pay Schedule > Update Settings > Change End Date > tick "Employees' attendance cut-off date is not same as pay period end date" > choose cut-off date > Update > Yes, Update Settings > Update. LOP after the cut-off date is not counted in that month.
- Remuneration types enabled per pay group are shown at the bottom of the Pay Schedule tab (Annual, Monthly, Hourly, Daily; plus Piece-Based).
- Src: 39946711740177, 39946655720209, 39946661760017, 50940843159313, 39946713584657

### Taxes and deductions settings per pay group
- Path: Pay Group > Configure > Taxes and Deductions > Income Tax tab > three dots > Update IT Declaration Due Date.
- Settings: monthly cut-off date (declarations after it are not used for that month's TDS); financial-year cut-off date (no declarations after it); new-joiner window in days after joining plus a separate cut-off for new joiners.
- Defaults shown in setup: monthly window 1st to 22nd; FY cut-off 22 January; new joiners after the cut-off can declare within 30 days of joining or by 22 February, whichever is earlier (22 Feb is customisable); proof due date usually aligned with FY cut-off. Declarations without proof by the due date are not counted for exemptions.
- Declarations before the cut-off are auto-approved. Option: "Require approval for any change in IT declaration submitted before <cut-off>". Option to allow declarations after the cut-off, with or without approval.
- "Enable Declaration Reminder Emails" toggle: reminders to payroll admin, approval/rejection emails to employees.
- Proof: "Employees are required to submit proof of IT declaration" + proof cut-off day/month. Best practice: proof cut-off at least 30 days after declaration cut-off.
- Tax regime: three dots > Update Tax Regime > "Allow Employees to Opt-in/Out" of the new regime (Sec 115BAC); if unticked only admin sets the regime. Set opt-in cut-off for existing employees, days for new joiners, and final cut-off for new joiners.
- Professional Tax tab > three dots > Enable/Disable PT for the pay group.
- Src: 39946620805265 (Upd 2025-12-21), 39946630038673

### Other pay group settings (Miscellaneous)
- Path: Pay Group > Configure > Other Settings > Miscellaneous Settings > three dots > Update Settings.
- Page & section restriction: "Hide 'My Pay' page from employees" hides the Finance / My Pay tab for that pay group. When ticked, extra options appear to hide taxable income details and to restrict by IP address.
- Component Rounding: "Round monthly value of components" with rounding rules; monthly net pay is also rounded to nearest digit. The Monthly Salary field on the payslip and salary breakup stays CTC/12 unrounded, so totals never exceed promised CTC.
- Src: 52712221262993, 39946525563153, 39946652912401, 39946562396817

### Remuneration types (annual, monthly, daily, hourly, piece-based)
- Annual (fixed yearly), Monthly (short contracts, interns), Daily (daily wage, contractors), Hourly (part-time, retail; pay tied to hours, payable hours logged directly), Piece-Based (per unit/session/order).
- Enable: Pay Schedule > Update Settings > Select remuneration types (tick Hourly etc.). Hourly needs Salary Structure > Create Hourly Salary Structure. When adding an employee choose Per Hour in Compensation. In hourly structures, an absolute value entered must be the annual value.
- Switch an employee: Payroll Admin > Employee Remuneration Details > Update (or bulk: tick employees > Change Remuneration > choose type and effective pay cycle > enter new salary and structure). Or profile Finances > Pay > three dots next to Revise Salary > Change Remuneration.
- Restrictions: cannot change remuneration type while salaries/payments are pending or on hold; the structure assigned with that remuneration type cannot be deleted afterwards; hourly employees cannot switch to monthly/annual within the same pay period (and vice versa).
- Range-based and custom structures are chosen from one dropdown.
- Piece-based: default component "Commission" auto-added (Allowance, recurring, taxable, no max limit, included in arrears, other settings off). Enable under Pay Schedule > Update setting > Piece-Based Remuneration. TDS config: enable/disable; default units for tax projection; slab-based or formula-based. In Run Payroll, Payable Units is the fifth sub-step; edit or Import Payable Units. Only Admin / Payroll Owner roles with Pay Groups, Payroll Settings and Employee Compensation access can set it up. Example: 45 sessions x Rs 2,000 = Rs 90,000.
- Src: 39946713584657, 39946700255761, 39946781489937, 39946830193041 (Upd 2026-10-23), 39946830050449

### Employee payroll status (enable / disable)
- Path: Payroll Admin > Operations > Payroll Status. Single toggle, bulk select, or Import Payroll Status (Excel column Enabled/Disabled).
- Disabled: not in pay register or payroll run, pending payments from earlier months ignored, My Finance page inaccessible to employee and admin.
- Enabling/disabling now also creates or ends the pay group assignment. Payroll status is versioned: if disabled for 6 months then re-enabled, rollbacks/re-finalisations of those months do not include the employee (also partial rollbacks).
- Use only for long-term exclusions (directors paid outside Keka, overseas assignment, externally paid contractors). Do not disable for: one month's non-payment, errors for one employee, exits; use hold instead.
- Cannot disable while the employee has pending dues; mark them Paid or Void first. Disable pop-up needs an acknowledgement tick; enable pop-up shows pay group and effective month.
- Src: 39946725861393, 39946772629905, 39946564381713

## 2. Salary components and salary structures

### Component flow and global repository
- Flow: add component to global repository (Payroll > Settings > Components) > add to pay group (Configure > Salary Components > Add Recurring / Add Ad-hoc Component) > add to salary structure(s).
- Recurring component types: Allowance; Reimbursable (claim with proof, shows on Form 16 as a line item, unclaimed part paid as taxable); Deductions (non-statutory, for example meal vouchers, insurance premiums); Reimbursements (claimed up to yearly limit, not shown on Form 16, unpaid portion added to Special Allowance). Earned Bonus is another type.
- Fields: Component Type, Name, Maximum Limit Per Annum (no one paid above it), Description, Tax exempt (then pick income tax section and exemption limit), "Requires submission of document proof (or bills)" (not available for deductions). Section Maximum Limit also editable.
- System-mandatory components are locked (lock icon). Predefined components (Medical Allowance, LTA, Conveyance) are tax-optimised; taxability and limits cannot be edited, so use a custom component if you need different rules.
- Ad-hoc: Add Ad-hoc Allowance (name, description, tax exempt + section + limit; can also require proof and mark section as valid under New Regime), Ad-hoc Deduction (name, description, "affects gross salary" for tax), Bonus (name, description only).
- Edit/delete in repository (name, description, max limit, tax exemption, proof). Delete from pay group via Delete icon.
- If the Adhoc Payment dropdown in payroll is empty, no ad-hoc components exist yet.
- Src: 39946663573009, 39946721937681, 39946622927505, 52635849903121, 52635841128721, 50938794174609, 39946523444113, 39946840200977, 39946617039761

### Component options inside a pay group
- Edit component in pay group gives:
  - Part of Flexible Benefits Plan / Bouquet of Benefits (employee allocates via claims).
  - Include in arrears calculation (needed for the component to appear in arrear breakup).
  - Allow override at employee level.
  - Pay outside regular salary: removed from main bank statement, separate payment statement; then optional "Hide component in payslip (and exclude from gross earnings calculation in payslip)".
  - LOP option "This component value is not impacted by Loss of Pay", optional "Adjust the difference amount against Special Allowance", and Set Threshold (LOP affects the component only after X days). Checkbox to exclude non-working days (weekends) when counting the threshold; visible only when a threshold is set.
  - "Mark this component as part of both Earnings and Deductions" (for example food coupons; not for BASIC or HRA).
  - Enable/disable toggle (for example NPS).
- Claim settings: frequency (monthly or once a year); max per claim: "Limited to accrued amount only" or "Any amount but not exceeding annual quota" (then pay all at once, or pay accrued now and split the rest monthly; example Rs 8,000 claim in month 5 pays 5,000 now then 1,000 x 3). Unclaimed at month end: paid as taxable (under special allowance or same component), carried forward, or void. Unclaimed at FY end (if carried forward): paid as taxable or void.
- Src: 39946663573009, 39946531777937, 39946770080657, 39946615975569, 39946526105617

### Salary structures: range-based, custom, daily wage, hourly
- Path: Pay Groups > Configure > Salary Structures (Range Based / Custom Salary / Daily Wage / Hourly).
- Range-based: edit range Lower/Upper Limit, Name, Description; Split Range; delete needs typing CONFIRM and moves employees to the next range.
- Component value: fixed value or formula on annual values of other components (example PF = 12% of annual Basic). Add Component from pay-group list.
- Custom: name, description, toggle PF, ESI, TDS method (slab or formula). Delete component (type CONFIRM); deleted amount shifts to Special Allowance. Clone, edit, delete structure. "This Structure is Eligible for Flexible Benefits Plan".
- Daily wage structures: create, edit, clone, delete; multiple allowed.
- Hourly Pay (OT rate): "+ Add Calculation" in Hourly Pay section, example Annual Basic / 2920 (Rs 3,60,000 / 2920 = Rs 123.29). Configure per structure. Overtime does not reach payroll unless this formula exists, even if an OT policy is assigned.
- Disabling statutory components in a structure hides them from employees who have them enabled. If TDS is off in the structure and a TDS override is set, the payslip shows "TDS / INCOME TAX MISSING".
- Example structures: intern structure with only Stipend; consultant structure with only consultation fee.
- Where assigned: Payroll > Reports > Salary Reports > Current Regular Salary > Structure Name column (filters Pay Group, Remuneration Type).
- Src: 39946778082449, 39946690061585, 39946536737809, 39946691785105, 39946847653265, 39946590819985, 39946497489809

### Formulas
- JavaScript notation: * and /; component names in square brackets [CTC]; parentheses for operations; BODMAS. Example ([CTC] * 10 / 100).
- Nested IF supported: =IF(cond1, r1, IF(cond2, r2, ...)). Example petrol allowance by CTC band: =IF([CTC]<1000000, 0, IF([CTC]<2500000, 120000, IF([CTC]<4000000, 180000, 240000))).
- Same syntax for notice period buyout and leave encashment policies.
- Src: 39946570774161, 39946563286673, 39946690061585

### CTC vs gross, employer contributions inside CTC
- When employer PF/ESI are inside CTC, components are solved together. Example: Basic 50% of Gross, Employer PF 12% of Basic (=6% of Gross), Employer ESI 3.25% of Gross; Gross = CTC / 1.0925. Monthly CTC Rs 20,833 gives Gross 19,069.79, Basic 9,534.90, ER PF 1,144.19, ER ESI 619.77; balance goes to Special Allowance.
- If CTC is too small to fit all components, lower-priority components drop out of the breakup. An oversized override (for example Basic override equal to CTC) also leaves only that component.
- Earned bonus is always over and above annual salary; cannot be inside CTC.
- PF "Other Charges" (EPF admin, EDLI) can be marked as part of annual salary, with option to hide them on the payslip (Contributions > Update PF Settings).
- NPS: enable NPS in pay group Recurring Components, add to structure, set formula. Note in article: employer contribution deductible up to 10% of Basic+DA (old regime) and 14% (new regime).
- Labour codes: structures are not auto-updated. Admin must edit formulas (example Basic = CTC x 50%, ESI wages = Basic + DA), check ESI eligibility (wages up to Rs 21,000), reprocess payroll and validate.
- Src: 50940528512913, 39946692005137, 39946718082449, 39946688854545, 39946515852689, 50939201839121

### Earnings & Deductions page (US-style)
- Payroll > Settings > Earnings & Deductions. Predefined earning types like Cash Tips, Group Term Life, Other Imputed, Non-Hourly Regular; deduction types Child Support Garnishment or Miscellaneous, pre-tax/post-tax. Cannot disable an earning type linked to employees. This article reads as Keka's US payroll, not India.
- Src: 39946786502801

## 3. Assigning and revising salary, arrears

### First salary for a new employee
- Profile > Finances > Summary > Setup Now: Annual Salary, Effective From (use date of joining), PF/ESI/LWF eligible ticks, Salary Structure Type > Save. Check under Finances > Pay > Salary > Salary Timeline.
- Src: 39946497351953

### Revise salary (single)
- Profile > Finances > Pay > Salary > Revise Salary: shows Current Salary and Previous Revision Date; enter New Salary (annual), Effective From, Salary Structure, view breakup, optional bonus ("Bonus amount is included in the new salary" + Add Bonus: component, fixed or % of salary, due date, note, Detailed Breakup toggle) > Revise. Shows under Salary Revision on the timeline.
- Edit an existing revision: Salary Timeline > three dots > Edit Salary (amount, effective date, structure, View Salary Breakup). Not possible once payroll is locked.
- Effective date must differ from the previous revision's effective date or an error occurs.
- Bonus split example: CTC Rs 20 L with 90/10 policy gives Fixed 18 L, Bonus 2 L.
- Src: 39946814260369, 39946653903505, 39946686728465, 39946562093713, 39946711702033

### Bulk revision and structure change
- Payroll Admin > Operations > Import Salaries with Effective Date > pick pay group > Excel template. Template options: new salary as fixed amount or % change; "Bonus amount is included & part of the new salary"; bonus as fixed or %. Columns: Structure Type, New Salary Amount, Percentage, Effective From (dd-mmm-yyyy), Bonus Amount, Due Date. Red headers mandatory.
- To change only the structure: leave Salary Amount blank and put 0 in Percentage.
- Several rows per employee with different effective dates schedule multiple revisions in one import.
- Flow: upload > Match Columns > Preview Data > fix errors and re-upload > Continue > Confirm.
- Src: 39946726268305 (Upd 2026-07-16), 39946794222609, 39946794465297, 39946569798033

### Mid-cycle revision and arrears
- India article: revision mid-cycle splits pay by days. Example cycle 20th-19th, revision 1 April, old Rs 30,000, new Rs 35,000: (30,000 x 12)/31 + (35,000 x 19)/31 = Rs 33,064.5.
- Backdated revision: arrears auto-calculated and paid in next payroll (old 30,000, new 35,000 from 1 April, April paid 30,000, May pays 35,000 + 5,000).
- Arrears view: Run Payroll > Salary on Hold & Arrears > Arrears tab > click Total Arrear Amount for breakup. Missing components need "Include this component in arrears calculation". Arrears only arise when previous salary was lower than current.
- Arrear sources: past-dated revisions, salary holds, LOP reversals, arrear LOP recoveries. PF and ESIC arrears are computed with salary arrears.
- No option to pick specific months of arrears. Workaround: revise effective current month (no arrears), then later re-revise with 0% change and an earlier effective date to release one month at a time.
- Revised CTC is applied only for remaining months; the system does not adjust to hit a target FY total. Admin must back-calculate (example target Rs 13 L FY total, revision from August configured as Rs 14,58,200).
- Mid-Cycle Compensation Revision article (Payroll > Run Payroll > Revise Pay, Segment A/B, paystub marker, contractors, hourly/piece-rate, off-cycle split, only one future-dated revision at a time, reload payroll if revision saved after run opened, processed revision cannot be applied retroactively) uses US paystub wording; likely Keka US payroll.
- Src: 39946600747665, 39946562093713, 39946569378065, 39946526105617, 50939515049105, 50939733240593, 50943556378513, 51151098650001

### Overrides at employee level
- Salary component override: Payroll Admin > Overrides > Employees' Salary Component Override; filter pay group and structure; enter annual value > Update. Bulk: Import Component Overrides. Values are annual, not monthly. No override = structure value. Remove by clearing the amount > Update. Requires the component's "allow override" setting.
- TDS override: pick pay group and FY > + Add Employee > From Month, To Month, monthly amount, comment. Bulk Import TDS Overrides (From Month, To Month, Amount, Comment).
- PF override: toggle PF on/off per employee; "Do you want to override monthly PF Value?" Yes > amount or formula.
- Statutory overrides (PT, ESI, TDS, LWF) also available in Run Payroll step 6.
- Src: 39946719976081, 39946561049105, 39946499417745

### Employee financial and statutory data
- Bank/payment mode: profile Finances > Summary > Payment Information > Edit: mode Bank Transfer / Cheque / Cash, Bank Name, Account Number, IFSC, Account Holder Name. Also from Payroll Admin (Salary Payment Mode & Bank Account Details). Bulk via Import Financial Information. Changes apply only to upcoming payroll; finalised months unchanged.
- Import Financial Information covers PAN, payment mode, bank, PF, ESI, LWF, PT, Aadhaar.
- PAN: missing PAN means flat 20% TDS. Edit from profile or Payroll Admin > Employee PAN Info (filter with/without PAN). Bulk fields: PAN, DOB, Parent/Spouse Name, Name on PAN.
- PAN change after 24Q/Form 16 generated: old filings stay on old PAN; revise on TRACES manually. Aadhaar change updates future PF/ESIC only.
- Statutory info: PF (Establishment ID, EPF only or EPF+EPS, not eligible / details not available, UAN, PF Number, PF Joining Date, Name on PF Account), ESI (not eligible tick, Establishment ID, ESI number), PT (Establishment ID auto-fills state and registered location), LWF (eligible tick). Bulk template columns include Employee Number (mandatory), Contributing to PF (Yes/No), PF Joining Date dd-mmm-yyyy, ESI Eligible, LWF Eligible.
- Investment declaration import: updates values but cannot delete a value via Excel.
- Previous income (mid-year joiner): employee My Finances > Manage Tax > Previous Income, edit per month.
- Src: 39946612932625, 39946569090577, 39946811411089, 39946766099985, 39946772618769, 39946840168209, 39946718021137, 39946667250833, 39946516727185, 39946794222609

### Bank account verification (penny drop)
- Rs 1 test deposit; add-on at Rs 5 per verification deducted from Keka credits.
- Single: profile Finances > Summary > Payment Information > three dots > Initiate Verification. Bulk: Payroll Admin > Payroll Status, Tax Regime & Financial Details > Employee's Payment Details and Bank Verification > filter by status/payment mode > Initiate Verification.
- Statuses: Verified (red mark = name mismatch), Verification Failed (reason via icon), Processing, Not Initiated.
- Bank name/account/IFSC change resets to Not Initiated. Name change alone needs no re-verification. Bank > Cash/Cheque > Bank needs re-verification only if new bank details are entered.
- Manage Payment shows a warning with Verify Now if verifications are pending.
- Src: 39946667920017

### Audit logs for finance
- Profile > Finances > Manage Tax > Previous Income > Past Actions icon: who changed what and when (salary, declarations, claims, loans).
- Report: Payroll > Reports > Salary Reports > Audit Reports > Employee Finance Audit Report; max range 366 days; Excel. Needs View Audit (Employee Finance), View / Download Audit Reports (Payroll); default for Payroll and Global Admins.
- Src: 39946613202321

## 4. Bonus, one-time payments and deductions

### Bonuses (ad-hoc and with payout date)
- Bulk: Payroll Admin > Payroll Imports > Import Bonuses with Payout Date > pick pay group > template lists all employees; delete rows not getting a bonus > upload > Match Columns > Preview. Pending bonuses are paid in that month's payroll. Same bonus type + same payout date overwrites the pending amount.
- Imported bonus maps to the salary structure of the first pending payroll month, not the latest revision effective date. Example: payroll locked to Feb 2026, revision from 1 Apr; bonus imported while March pending uses March structure. Lock March first.
- In Run Payroll step 3 each due bonus gets Pay / On Hold / Void / Pay Outside Keka Payroll / Partially Pay.
- Src: 39946711756945, 50942268130961, 39946563404561

### Earned bonus (accrual bonus, statutory bonus)
- Component Type Earned Bonus (name, description, max limit). In pay group set Bonus Cycle and Payout Month. Add to salary structure as formula or fixed value; applies to everyone on that structure.
- Accrues monthly based on joining date, exit date and payable days; only when salary is processed; no accrual if salary on hold or voided. Revision arrears accrue in the month the revision is processed.
- Appears in Pre-Payroll Actions only from the payout month. On exit: pay up to exit date or void.
- Employee sees it in Salary Timeline > Bonus (Fixed = ad-hoc, Earned = accrued) with Payout Details; cannot edit.
- Bonus cycle cannot change once accrual started. Cannot edit/delete from employee finances (structure controls it).
- Report: Payroll > Reports > Payroll Run Reports > Earned Bonus Report. Example use: Payment of Bonus Act cycle April-March paid in October.
- Src: 39946718082449

### Ad-hoc payments and deductions in payroll
- Run Payroll step 4: Ad-hoc payments (Add Employee, type, amount, comment, or Import Adhoc Payments); Ad-hoc Deductions (same, Import Adhoc Deductions).
- Reports: One Time Payments Report, One Time Deductions Report.
- Src: 39946563404561, 52741852769297

### Reimbursable claims (admin override)
- Payroll Admin > Reimbursable Component Claims (Manual Override) > pick reimbursement > filter pay group / structure > enter amount in "Claim for <Month>" (Accrued Balance shown) > Save & Close. Bulk Import Employee Claims.
- Run Payroll step 4 Salary Component Claims: Review Claim, edit payable amount, set payout month, view attachments, approve/reject.
- Src: 39946584056337, 39946563404561

### Leave encashment and notice period buyout policies
- Payroll > Settings > Leave Encashment > Add Encashment Policy: name + per-leave formula or fixed value (+ Existing Salary Component). Edit, Set as Default, Delete.
- Payroll > Settings > Notice Period Buyout > Add Buyout Policy: name + per-day calculation expression. Used in F&F: Exits > Manage > Finances > Review & Finalise > Others > Notice Period Buyout (Yes, pick policy, auto amount, or enter days and amount manually).
- Src: 39946693198353, 39946699424401, 39946746657681

### Post-F&F additional settlement
- Org > Exits > Exit Process > Exited > Manage > Add Additional Settlement: pending bonuses (pay full, part, void), ad-hoc payments (name, amount, taxable tick, notes), ad-hoc deductions, TDS auto-calculated (override with reason, logged). Finalise > Settlement Date > Provisional F&F Statement; paid in next payroll.
- Editable/deletable until processed, then view-only. Final F&F Statement for it; original F&F unchanged. In TDS Override, Projected Amount (Interim) shows "Auto Calculated".
- Src: 42594036245137 (Upd 2026-03-12)

## 5. Hold salary, stop payment and arrears release

### Two hold types
- Run Payroll > Salaries on Hold & Arrears.
- Salary Processing On Hold: holds net pay and statutory deductions; employee not in pay register, no component values, no PF/ESI etc. Actions: Continue Hold / Process as Usual / Void Processing; remove via trash icon.
- Salary Payout On Hold: salary is processed (statutory still applies), only payout held; release later.
- Add via + Add Employee or Import Processing/Payouts on Hold.
- Release: + Add Employee > Pay Action Process as Salary (or Process as Arrears).
- Legal note in article: holding is allowed with written consent, unserved notice, or pending background verification; not for poor performance.
- Src: 39946600687761, 39946688723729, 39946563404561

### Partial salary hold
- Hold a percentage of net pay or a number of days. Example: 28 payable days, hold 15, pay 13 now; next month release as arrears or void with no impact on future payroll.
- Available in Salary on Hold & Arrears (second tab) and New Joinees & Exits tabs.
- Src: 39946830821137, 39946830930705 (both thin, Upd 2026-04-08)

### New joiner added after month locked
- No payroll record exists, so no arrears. Fix: partial rollback of that month for one employee with no tax/salary change > New Joinees tab > Hold Salary Processing This Month for the joiner > process and verify the rolled-back employee's net pay is unchanged > lock > next month release from Salary Processing on Hold as arrears.
- Src: 50942567915537

## 6. Attendance and LOP inputs to payroll

### Where LOP comes from
- Unpaid leave requests (leave type must be in the employee's leave plan); attendance penalties if Penalization Policy > "Consider all Penalties as Loss of Pay" is on; LOP overrides in payroll.
- Mid-month joining/exit reduces payable days; those days are not LOP.
- Src: 39946660432401, 39946565859473, 39946786107921

### LOP adjustment and reversal in Run Payroll
- Step 1 > LOP Summary: system LOP per employee; LOP Adjustment column/tab with comments; Add Employees; Import LOP Days (red headers mandatory).
- LOP changes made in payroll do not show in leave history or leave reports.
- LOP Reversal: + Add Employees (LOP Month, Reversal Days, Comment) or Import LOP Reversal (template lists employees with past LOP). Up to 3 previous months. Not possible if past LOP was imported rather than processed in Keka. Paid in current payroll.
- Src: 39946565859473, 39946653642129, 39946563404561

## 7. Run payroll: steps, validation, lock, rollback

### Step 1: Leave, Attendance & Daily Wages
- Leave Applied: approved and pending leave; Approve/Reject with reason.
- No-attendance days: three dots > Deduct Leave (leave type, days). Skipping gives a mismatch warning.
- LOP Summary, LOP Reversal, Payable Units (daily, hourly, per-unit staff; privileged users override; import). Save & Close.
- Src: 39946563404561 (Upd 2026-04-07)

### Step 2: New Joinees & Exits
- New joiners pay actions: Hold salary processing, Process as salary, Void salary processing, Hold salary payout, Void salary payout, Already paid (outside Keka). Row expands to regular salary, working days, salary to pay. Comments.
- Employees in exit process: same pay actions.
- Full & Final Settlements pending: link to F&F page; status Approved > Finalized.
- Src: 39946563404561

### Step 3: Bonus, Salary Revisions & Overtime
- Bonus actions (Pay / On Hold / Void / Outside Keka / Partially Pay). Salary revisions effective this cycle (old, new, % change): Continue to Hold or Release. Overtime: adjust amount; Pay / Void / Paid Outside Keka. Shift Allowance: adjust; Pay / Hold / Void / Paid Outside Keka.
- Src: 39946563404561

### Step 4: Reimbursements, Ad-hoc payments, Deductions
- Salary component claims, Expenses (cash advance approve/reject, settlements and expense claims), Ad-hoc payments, Ad-hoc deductions.
- Src: 39946563404561

### Step 5: Salary on Hold & Arrears; Step 6: Overrides and finalise
- Step 5 as in hold section. Step 6 override PT, ESI, TDS, LWF; review summary; Save & Close marks month Completed.
- After lock, Payroll Outcome shows a persistent banner and Manage payslips card (total employees, released, unreleased/on hold) with Release Payslips until all are released, even when the section is collapsed.
- Src: 39946563404561, 39946667484177

### Errors, validations and guided fixes
- Payroll stops for an employee if essential data (statutory, bank) is missing. Review All Employees > Step 1 Net Salary Review > Step 2 Unprocessed Salaries > Error Message column.
- Errors and Guided Fixes: dashboard banner with counts ("N errors & M warnings ... fix them to proceed with locking payroll"); Review & Fix full-screen modal with Error Name, Error Details, Ways to Fix; views By Employee (default) and By Error; some fixes link to profile/settings.
- Imports (5 templates): errors grouped by column (accordion) and error type (for example Duplicate Employee Number, Invalid PAN), row-level with Fix column (sticky). Sync imports allow inline edit; the async one needs download-fix-reupload.
- Form 24Q error grid has a Fixes column. Unprocessed Employees tab has Fix Now banner, Month and Status filters.
- Net pay can never show negative; when deductions exceed gross, net pay shows 0.
- Src: 39946622456337, 39946817596305 (Upd 2026-06-05), 39946687979153

### Preview run and provisional payslips
- Process Payroll / Preview Run generates provisional payslips while status is Pending; visible only to Global/Payroll Admin. Re-run picks up legal entity changes (logo, address) for upcoming months; finalised months unchanged.
- Src: 39946560157329, 39946656135825

### Lock approval (maker-checker)
- Payroll > Settings > Approval Workflow: actions Lock Payroll and Compensation Change (salary/bonus updates); payroll settings changes also covered.
- Rules: criteria with all/any match, approval chain of roles (or no chain), priority order; default rule becomes "none of the above match". Rule activity log. Cannot delete a rule with pending requests; cannot disable the workflow with pending requests. Only explicit roles shown in chains.
- Lock button becomes Lock & Send for Approval; comment; initiator can withdraw until first approval. While pending: payroll stays unlocked, pre-payroll actions and processing blocked (also for other months), viewing allowed, month shows Pending.
- Pending salary/bonus change blocks further salary/bonus actions; only one pending salary revision at a time. Settings change takes effect after approval and regenerates salary structures.
- Approvers: Inbox > Taken Action > Payroll > Approve; then Archived Requests.
- Src: 41388353533073 (Upd 2026-04-01), 39946830982673

### Rollback (reopen)
- Run Payroll > month > three dots > Rollback Payroll > All employees in this month (reason + type CONFIRM > Rollback Finalization) or Only selected employees (Click Here > select > Rollback).
- Cannot be undone. Bank transfer statements, payslips and other documents are cleared and regenerated only on re-finalise.
- Full rollback re-applies: IT declarations (TDS changes), salary revisions made after finalisation (may create arrears), PF overrides from current month, financial info changes, structure/formula changes. Employee exits are reverted, earlier overrides cleared, F&F settlements rolled back.
- Single-employee rollback does not allow statutory overrides for that month.
- Imported payroll data can be deleted only by Keka Support Operations.
- JVs must be regenerated after rollback; old ones go to Archives.
- Src: 39946617919249 (Upd 2026-07-08), 39946611116433, 39946770475153

### Mid-year migration: skip month and import history
- Run Payroll > month > "Skip using Keka this month" > Confirm (only if no earlier month is finalised) > Import Payroll Data (template, Match, Complete).
- Payslips from imported salaries are admin-only by default; Payslip Settings toggle "Display payslip generated via imported salaries to employees".
- Src: 39946621806481, 39946807409553

## 8. Off-cycle payroll

### Running off-cycle
- Uses: termination payouts, missed salaries, bonuses/commissions/expenses, emergency payments.
- Run Payroll > a finalised payroll as base > Run Off-Cycle Payroll > choose action type(s) > details > select employees > review sections > Save and Proceed > Lock & Continue > View Details (regular vs off-cycle summary).
- Inputs by type: Pending Salaries (LOP and reversals, revisions, OT and shift allowance, reimbursements read-only, overrides editable); Pending Bonuses (edit amount/payout date; cannot add new bonuses in the run); Pending Expenses (read-only); Full & Final (view-only); Pending Leave Payments (advances read-only, year-end encashment editable, year-round view-only); Others (ad-hoc payments/deductions editable incl. import, no import from previous month; air tickets view-only). Multiple types combine; only employees with pending payables appear.
- Src: 39946668015889 (Upd 2026-07-10), 39946812385681

### After off-cycle
- Post-payroll actions available even if regular payroll is not locked. Included in dashboard aggregates and pay register.
- Manage Payslips tabs Regular / Off-Cycle; release, hold, send, bulk download; Off-cycle Type column; file name "[Employee Name] - Payslip - [Off-Cycle Name] - [Month Year].pdf".
- Manage Payments dropdown: Regular plus each off-cycle; separately paid components get own tabs plus a Salary tab. Salary payment automation works for off-cycle.
- Cannot delete an off-cycle once payment is initiated or done ("Off cycle cannot be deleted as payment has already been initiated for employees").
- PF, ESI, PT, LWF, IT sections show Regular / Off-Cycle / Consolidated views.
- Employee view: month accordion with a tag when regular and off-cycle both exist; off-cycle payslips omit tax computation summary, loan details, leave balances. Tax is computed on a consolidated monthly basis; Tax Change Reason recalculated on each run. Only released payslips visible to employees.
- Src: 39946785501073, 39946842907793

## 9. Payslips

### Payslip settings (per pay group)
- Path: Pay Group > Configure > Other Settings > Payslip Settings > Update Settings.
- Options: Append Tax Calculation Summary; Additional Salary Column (YTD totals or Actual Gross per component); Exclude N/A fields; Loan Details; Leave Summary (needs active leave plan; may not show in UI preview but is in the downloaded PDF); Arrear Breakup; Display payslips from imported salaries; Include allowances and employer contributions outside annual salary; Include overtime hours.
- Template: 3 sections (Earnings, Contributions, Deductions) or 2 sections (Earnings, Deductions). Preview Template. Drag fields from Available to Selected and reorder.
- Password protection toggle; password is the employee's PAN in uppercase.
- Applies to the whole pay group (no per-employee layout); from next pay cycle / non-finalised months; old payslips unaffected.
- Logo comes from Org > Org Structure > Legal Entities > Registration Information > Edit > Add Logo.
- Hide one component: pay outside regular salary + Hide component in payslip. Hide PF admin/EDLI charges via PF settings.
- Src: 39946768555409, 39946693221649, 39946523501969, 39946563207697, 39946782740497, 39946524997777, 39946531342609, 39946688854545, 39946618716305

### Release, hold back, email, download
- Run Payroll > finalised month > Payroll Outcome > Manage Payslip and F&F Statements (only for finalised months). Filter by business unit, department, location. Actions: Release Payslips, Send Payslips by Email, Hold Back Payslips (hide an already released slip), Generate and Download. Three-dot per employee.
- Bulk download: select employees > Download Payslips > Yes > click here link. Only for finalised payroll.
- Employees: My Finances > My Pay > Pay Slips (web and mobile), download icon.
- F&F statements: bulk via Manage payslips and F&F statements > F&F statements tab; single via Org > Exits > Exited > Manage > three dots under Finances. Sent to personal email of exited employees.
- Src: 39946523519377, 39946521897233, 39946500212881, 39946565811985, 39946667484177, 47983240704273

## 10. Salary payment, bank files and accounting

### Manage payments and bank transfer statement
- Run Payroll > completed month > Payroll Outcome > Manage Payments > Employee Payables > Download (bank/salary transfer statement: employee ID, name, account number, amount).
- Split Batch: three dots > batch name > tick employees > Create Batch.
- Components paid outside regular salary get a separate payment statement.
- Report: Monthly Batch Payment - Bank Transfer, Cheque, Cash.
- Salary payment automation is referenced (works for off-cycle; pending bank verification warning in Manage Payment) but no article in this set describes bank partners, file formats or direct disbursal setup.
- Src: 39946515154577, 39946530870033, 39946785501073, 39946667920017, 39946663573009

### Accounting integrations (JV)
- Zoho Books: Payroll > Payroll Admin > Accounting > Integrations > Zoho Books > Setup (or Apps > Configure) > connect (Zoho login, OTP, Accept) > pick organisation if several > map each salary component to an account with Debit/Credit (debits must equal credits) > Save.
- After finalisation: Journal Vouchers > Create Zoho Books JV > Generate (components processed, totals across employees) > Export to Zoho Books (Accountant > Manual Journal) or Download XLSX.
- Regenerate after rollback/re-finalise; older JVs of the month move to Archives. Exported JVs cannot be deleted. Changing the mapped organisation clears mapping; old JVs remain; new JVs go to the new org.
- Tally: Apps > Tally > Configure > Payroll Admin > Accounting > Setup > + Add Salary Component (map Keka component to Tally) > Save & Close.
- Src: 39946770475153 (Upd 2025-11-04), 39946663278225

### Payroll Run Reports
- Payroll > Reports > Salary Reports > Payroll Run Reports. Reconciliation: Arrear Report, Contribution/Deduction Reconciliation (two months), Employee Reconciliation, Gross Component Reconciliation (two months), Compare Payroll Components, Employee Payroll Status. Cost: Annual and Monthly Cost (incl. outside-gross items), Group Wise Actuals (department/cost centre), Pay Register (with financial details). Status: New Joinees, Exited, Head Count Monthly. Payments: One Time Payments/Deductions, Monthly Batch Payment, OT Payments, Payroll Journal Vouchers, Shift Allowance Payments. Gratuity (incl. excluding LOP, monthly accrual liability), Leave Encashment, Air Ticket Advance Accrual, Earned Bonus. Scheduled Reports, Create Custom Report.
- Src: 52741852769297 (Upd 2026-11-06)

## 11. Payroll FAQs and gotchas
- Component overrides are annual amounts. [39946561049105]
- Salary edit is blocked once payroll is locked. [39946686728465]
- Pay group change needs rollback of movement month and next month. [39946839682065]
- LOP edits in payroll never reach leave history. [39946565859473, 39946660432401]
- LOP reversal only 3 months back and only for LOP processed in Keka. [39946653642129]
- Bonus import uses the structure of the first pending month. [50942268130961]
- Revision effective date must differ from the previous one. [39946562093713]
- No per-month arrear selection; workaround with 0% re-revisions. [50939515049105]
- OT needs Hourly Pay formula in structure. [39946847653265]
- TDS override without TDS enabled in structure prints "TDS / INCOME TAX MISSING". [39946590819985]
- Net pay floors at 0; no negative net pay. [39946687979153]
- Monthly salary on payslip is never rounded (CTC/12). [39946562396817]
- Bank detail changes do not touch finalised months. [39946612932625]
- Disabling payroll is versioned and blocked by pending dues. [39946772629905]
- Labour code compliance needs manual formula changes. [50939201839121]
- Stub / thin articles: 39946830982673 (approval workflow FAQ, 4 lines), 39946830821137 and 39946830930705 (partial hold, no field-level steps), 39946721937681 (overview only), 39946830050449 (announcement only), 39946700255761 (announcement).

## 12. Provident Fund (PF / EPF / EPS / EDLI)

### PF settings for a pay group
- Path: Payroll > Settings > Pay Groups > Configure > Contributions > three dots > Update PF Settings. Toggle at top enables/disables PF for the whole pay group > Update. Advice: disable PF on a pay group made for consultants or non-employees. [39946817571729] [39946716835345]
- Settings inside the PF window that the articles name:
  - "Yes, Employee PF amount to statutory minimum" (restrict to the statutory wage ceiling). If set to No, PF follows the expression in the salary structure, for example Basic 40,000 x 12% = 4,800, not capped. [51244868250385]
  - Employer Contribution: "Hide Employer's contribution towards Provident Fund from Payslip". When hidden, the employer PF amount is taken out of Gross earnings so net pay still matches, and it is deducted from the employee's Special Allowance. [39946568665745]
  - Additional Settings: "Do not adjust (reduce) Special Allowance value, in case PF contribution is impacted by LOP". If there is no Special Allowance, the PF proration adjustment goes to the next available taxable component. [39946522104593]
  - EDLI exemption option (for employers with an approved alternative group insurance under EPFO rules). When on: EDLI is not in the salary structure, not calculated in payroll, not in payroll/statutory reports and excluded from the ECR file. Enable only with valid EPFO exemption. [39946716835345]
  - ABRY scheme eligibility checkbox, with choice of "both employee and employer shares covered" or "employee share only". [39946525283345]
- PF/ESI/LWF can each be set as Inside CTC or Outside CTC. Outside CTC employer contributions now show in the Pay Register (Settings > Contributions > three dots > View Settings). [47955353405329]
- PF can also be switched off per custom salary structure (Configure PF, ESI and TDS for this structure). [39946557736465]

### Wage ceiling (₹15,000 to ₹25,000 from 17 Sep 2026) and rates
- EPF statutory wage ceiling raised from ₹15,000 to ₹25,000 per month, effective 17 September 2026. Article table: max employee PF at 12% ₹1,800 to ₹3,000; max employer EPS 8.33% ₹1,250 to ₹2,083; max employer EPF 3.67% ₹550 to ₹917; EDLI 0.50% ₹75 to ₹125. [51244868250385] (Upd 2026-12-04)
- Employees with PF wages between ₹15,000 and ₹25,000 "may now become eligible" for mandatory coverage; examples: wages 20,000 gives ₹2,400; 25,000 gives ₹3,000. [51244868250385]
- September 2026 is pro-rated: 1-16 Sep ceiling ₹15,000; 17-30 Sep ceiling ₹25,000. Pro-ration is NOT automatic for employees who joined, had a salary revision or exited in September; admins must calculate and override PF manually. Payroll finalised before 25 Sep, 8 PM may have deducted a flat ₹3,000; rollback and rerun. [51244868250385]
- Revised ceiling applies to PF calculations, PF components, EPS and EDLI, PF ECR and PF reports. Revised amounts are not applied automatically if the PF setting is unchanged from the previous month; updating the salary structure or PF contribution regenerates the structure. [51244868250385]
- PF Other Charges = EDLI + EPF Admin Charges. EDLI = 0.50% x min(PF wages, ₹25,000), max ₹125/month. EPF Admin = 0.50% x applicable PF wages, NOT capped at the EDLI ceiling. Examples: wages 10,000 = ₹100 total; 15,000 = ₹150; 20,000 = ₹200; 25,000 = ₹250; 30,000 = 125 + 150 = ₹275; Basic+Special 1,13,582 = 125 + 568 = ₹693/month. [50942354157329] (Upd 2026-11-17)

### Employee-level PF, EPS and VPF
- Enable/disable PF per employee: Payroll Admin > Operations > Overrides > PF (Provident Fund) Override - Employer and Employee Share, including VPF > Edit > toggle. Bulk: Import in Bulk > Excel template "PF Enabled" Yes/No > upload > match headers > Complete > Confirm. [39946500490897]
- EPS membership: three paths. (1) Profile > Finances > Summary > Statutory Information > PF Account Information > enable "Employee is a member of EPS". (2) Payroll Admin > Operations > Employees' Statutory Info > Edit or Import Bulk. (3) Payroll Imports > Import Financial Information Excel. [39946499097745]
- PF override (individual): toggle "Do you want to override monthly PF value?" Yes > amount or formula; optionally update Voluntary PF (VPF) or prorate PF by working days. Rules: employer contribution must not exceed employee contribution; to revert, set toggle to No in the next month. [39946546604433]
- PF override (bulk in-app): select employees > Bulk Override PF > amount or formula such as [Basic]*0.12 (+Existing Salary Component). Excel import accepts numeric values only; formulas only via in-app bulk override. [39946546604433]
- No separate VPF settings article; VPF is handled inside the PF override screen. UAN is not named in any part C article (PF details are entered under PF Account Information).

### PF recalculation and arrears
- PF is now automatically recalculated when arrear LOP is processed (employee and employer shares, prorated on revised EPF wages), shown in payroll summary, payslips and statutory reports. Earlier only salary components were adjusted. [44656977167761] (Upd 2026-03-11)

### PF ECR file and NCP days
- After payroll, Keka generates ECR files for PF, ESIC contribution sheets and challan files formatted to portal standards. There is NO API/auto-sync with EPFO or ESIC; admins download and upload manually to the EPFO Unified Portal / ESIC Employer Portal. [39946840106641]
- PF wage in ECR is reverse-calculated from the rounded PF amount, so it may not equal the base: Basic 12,953 x 12% = 1,554.36, rounded 1,554; ECR PF wage = 1,554 x 100/12 = 12,950. [39946736938769]
- NCP (non-contributory period) days come from LOP days, limited to the employment period: exit mid-month counts only LOP on/before date of exit (exit 20 Apr with zero wages = 20 NCP days); joiner counts only LOP on/after date of joining (join 21 Oct, LOP to 31 Oct = 11 NCP days). [53041688076049] (Upd 2026-11-17)

### ABRY (Aatmanirbhar Bharat Rozgar Yojana)
- Registration window Oct 2020 to Mar 2022; benefit for 2 years from registration. Under 1,000 employees: government pays employee and employer PF; 1,000+: employee share only. Eligible only while monthly EPF wage < ₹15,000; crossing it ends eligibility. [39946525283345]
- Enable at pay group (Update PF Settings checkbox) then per employee: Profile > Finances > Summary > Statutory Information > Edit > "This employee is eligible for ABRY compliance". Shows "Eligible for ABRY" badge and an "Additional Benefits from ABRY scheme" section in the salary breakup. Run Payroll > Provident Fund section shows count covered and View Breakup (government vs organisation). Total cost shows only the PF the organisation remits. [39946525283345]

## 13. Employees' State Insurance (ESI)

### Eligibility, rates and contribution periods
- Applies to employees earning less than ₹21,000/month gross, or those already in the contribution cycle. Default rates: employee 0.75%, employer 3.25% of gross; "usually calculated on a capped gross salary of ₹21,000". Coverage threshold "in most states" 20 employees (Labour Codes article says ESI generally applies to establishments with 10+ employees, and is mandatory even for one employee in hazardous work). [39946685568785] [39946725885073] [41464340017937]
- Contribution cycles: 1 Apr - 30 Sep and 1 Oct - 31 Mar. [39946685568785] [39946862083729]
- Cycle rules: if ESI is deducted in the first month of a cycle it continues through the cycle even if eligibility later changes to No. If not deducted in the first month it stays off for the rest of the cycle; Keka does not auto-compute ESI when eligibility is switched to Yes mid-cycle; Global/Payroll Admin must override manually; next cycle applies automatically. [39946862083729]
- New joiner mid-cycle: Keka checks ESI Previous Income for the cycle's months; if missing, employee may show as Ceased. Fix: Profile > Finances > Manage Tax > Previous Income > Edit (add ESI previous income) and reprocess, or override ESI. [50941976604433]
- Arrears: ESI contribution now includes arrears paid in the contribution period (ESI basic = current month salary + arrears), while eligibility stays based on the current month's promised salary. Example: basic 10,556 + arrear 8,334 = 18,890; employee 0.75% = ₹142, employer 3.25% = ₹615 (previously ₹80 / ₹344). Shows in Pay Register, payslip, ESI ECR. [41208072170385]

### Pay group and employee settings
- Pay group: Contributions > three dots > Update ESI Settings > toggle; disabling asks "Yes, Disable ESI"; status then shows Disabled. Employer share options: "No ... paid by employer over and above Annual Salary" (outside CTC) or "Yes ... forms a part (and is deducted) from Annual Salary" (inside CTC) with option "Hide Employer's contribution of ESI from Payslip". [39946685568785] [39946725885073]
- Employee: Payroll Admin > Operations > Employees' Statutory Info > (filter ESI Eligible) > Edit > Employee's State Insurance > tick "Please Provide ESI Details". Employee and employer ESI numbers are asked; if no ESI number, an option still deducts ESI. ESI cannot be enabled for an employee if disabled at pay group level. [39946599207441]
- ESI can also be turned off per custom salary structure. [39946557736465]

### ESI overrides
- Payroll Admin > Operations > Overrides > ESI Deduction Override > pay group + FY > + Add Employee > Override Range (From/To month), employee and employer amount per month, Comment > Save. Bulk: Import ESI Overrides (Excel; red columns mandatory; match columns, preview). Current month: Run Payroll > Override (PT, ESI, TDS, LWF). [39946563561617] [50941976604433]
- F&F: Exits > Manage > Finances > Review & Finalise > Others > Contribution Overrides > ESI pencil > "Override system calculated value/amount" > employee and employer share + comment. [39946568348561] (article truncated)

### ESIC monthly return
- Payroll > Reports > Salary Reports > ESI Statutory Forms > ESI Monthly Return (Electronic) > pay group, year, month, ESIC Establishment ID > Run > download Excel or PDF. Upload to ESIC portal is manual. [39946522070545] [39946840106641]

## 14. Professional Tax (PT)

### Setup, registered states and slabs
- State tax; article states max ₹2,500 per year. PT is calculated from the employee's location and the organisation's registered PT filing details. [39946569887121] [39946688501393]
- Filing Details > Professional Tax > PT Registered States. Add PT Registered State: State, Location Name, Establishment ID, Registration Date, Authorized Signatory, Linked Locations (other states/locations that follow the same PT rules, to avoid duplicates). Ways to add: + Add, "Click to Add" ribbon showing missing PT info, three dots > Add New PT Location. View Slab button shows slabs. Edit per state; delete via icons. [39946667222161] [39946688501393] [39946569887121]
- A temporary Establishment ID can be entered if registration is pending "if permitted", then replaced. Missed months: update Establishment ID and employee PT details (bulk via Employee Statutory Info), then add arrears manually in current payroll (e.g., ₹200 x 5 months Apr-Aug = ₹1,000; use each month's slab if it varies). [50982469127953]
- PT formula in salary structure: Range Based > Edit Salary Structure > Professional Tax under "Contributions and Deductions - Base Value for Calculations" > Edit > formula using JavaScript notation ([CTC] in square brackets, *, /, brackets, BODMAS). Same for Custom salary. [39946661078673]
- Remove PT from a structure: three dots > Delete Component > type CONFIRM. If payroll already processed, a new salary structure version is created. [39946555757585]
- PT frequency can be Monthly or Half-Yearly. [43889873965329]

### State-specific logic
- **Tamil Nadu:** PT slab by local body: Chennai, Salem, Coimbatore, Trichy, Madurai, Tirunelveli, Hosur, Dindigul, Tambaram Corporations, or Panchayat (dropdown on the TN PT location). Half-yearly periods Apr-Sep (due 30 Sep) and Oct-Mar (due 31 Mar); special values for March and September. [42629831023121]
- TN half-yearly slab example used in an FAQ: up to 21,000 nil; 21,001-30,000 ₹135; 30,001-45,000 ₹315; 45,001-60,000 ₹690; 60,001-75,000 ₹1,025; above 75,000 ₹1,250. If PT is monthly but enabled mid half-year (e.g., from July), the pending amount is caught up, so August may show ₹812 instead of ₹203. [50940267613457] (Another article's Chennai example uses ₹425 for 30,000-45,000; slabs differ by local body.) [43889873965329]
- **West Bengal:** revised salaried slabs from 1 Oct 2026 (exemption threshold ₹10,000 to ₹20,000): up to 20,000 nil; 20,001-30,000 ₹100; 30,001-50,000 ₹140; 50,001-1,00,000 ₹170; above 1,00,000 ₹208 (old: 110/130/150/200). Months up to Sep 2026 keep old slabs including rollbacks; arrears and F&F use each month's slab; employer/professional/trader categories (effective 1 Apr 2027) not covered. [51989874432273] (Upd 2026-10-16)
- **Tamil Nadu / Kerala exits:** for half-yearly PT, exit in a non-deduction month still deducts PT up to the exit month. [42629831023121]

### Exit, resettlement and transfers
- Exit with half-yearly PT: exit in contribution month = full PT on period wages (e.g., Chennai, exit 15 Jul, wages 38,322, PT ₹425). Exit in a non-contribution month: PT still deducted by default; "configuration-based control may be introduced in the future". Monthly PT: total wages to exit computed, remaining PT deducted in final payroll. [43889873965329]
- Resettlement (re-payment after F&F): PT auto-calculated. Monthly PT uses resettlement earnings only (previous F&F earnings ignored); half-yearly uses cumulative period earnings and charges the differential. Tax Override "Overridden Amount" blank by default; PT hidden there if PT does not apply to the pay group. Old regime: counted under 16(iii); new regime: deducted but not a 16(iii) deduction. Needs PT component in the salary structure. [50176880894481] (Upd 2026-08-27)
- Previous-employment PT and mid-cycle state transfers (e.g., Bangalore to Chennai): Keka cannot change its standard logic; use PT override. [50941663156369]

### PT overrides
- Payroll Admin > Operations > Overrides > PT Deductions Override > pay group + FY > + Add Employee > From/To range, amount, comment. Bulk: Import PT Overrides (Excel). Current month: Run Payroll > Override (PT, ESI, TDS, LWF) > PT Override, then Process Payroll. [39946643721105]

## 15. Labour Welfare Fund (LWF)

### Settings and filing details
- Article says LWF applies in 16 of 37 states/UTs, with state-specific amounts and monthly, half-yearly or annual frequency. Keka calculates LWF from the organisation's registered state; other locations can be mapped to the registered state (Filing Details > LWF > Edit > signatory, add states > "Location of employees linked to <state>"). [39946561338001]
- Add LWF Filing Details: State, Establishment ID, Registration Date, Authorized Signatory, linked locations; View Slab shows state slabs. [39946667222161]
- Pay group: Contributions > Update LWF Settings > toggle; employer share inside annual salary (Yes) or over and above (No); if inside, option to hide employer contribution from payslip (excluded from gross). Proration for new joiners joining mid-period. [39946712012433] (video duplicate 39946871713553 is a stub)
- Kerala IT & ITES Welfare Scheme: toggle "Applicable under IT Act (Kerala)" in LWF configuration applies a fixed ₹100 employee + ₹100 employer instead of slabs; Kerala-based employees only. [45691549490193]

### LWF overrides
- Payroll Admin > Operations > Overrides > LWF Override > + Add Employee > From/To month, employee and employer amounts per month, comment. Bulk via Import LWF Overrides. Current month via Run Payroll > Override (PT, ESI, TDS, LWF). F&F via Contribution Overrides. [39946500109073] [39946568348561]

## 16. Statutory filing details and employee statutory info

### Pay group filing details
- Payroll > Settings > Pay Groups > Configure > Filing Details: tabs Income Tax, PF, ESI, LWF, PT. [39946547369105] [39946667222161]
- Income Tax: PAN, TAN, TAN Circle, CIT (TDS) Location, Authorized Signatory for Form 16 (Update IT Filing Details via three dots). PF: Name (label), Registration Date, PF Registration Number, Authorized Signatory; multiple entries allowed. ESI: + Add New ESI Statutory Info (multiple rows). [39946667222161]
- Authorized signatories live at Org > Org Structure > Legal Entities > Authorized Signatories: Name, Designation, Email, Father's Name, Address. [39946745149073]

### Employee statutory info
- Individual: Profile > Finances > Summary > Statutory Information > Edit (PF, ESI, PT, LWF). Or Payroll Admin > Operations > Employees' Statutory Info > Edit. Bulk: Import in Bulk Excel, or Payroll Imports > Import Financial Information (financial + statutory together). [39946659759377]

## 17. Gratuity, NPS and other statutory items

### Gratuity
- Enabled per exit in F&F: Exits > Manage > Finances > Review & Finalise > Page 1 Payable Components > Others > Gratuity > "Employee is eligible for gratuity payment" (5+ years). [39946737510929]
- Tax exemption = MIN(actual gratuity, 15/26 x last drawn salary x eligible years, ₹20,00,000). Last drawn salary = Basic + DA by default; other components (LTA, special, HRA, bonus) excluded; to include them, calculate manually and enter in "Gratuity Last Drawn Salary" during F&F. [39946690725009] (article ends at a heading)
- Setting "Pay entire gratuity amount as taxable" makes 100% taxable; disable it in Review and Finalise > Others > Gratuity. [39946839667345]
- Work Week for Gratuity Calculation: 5-day or 6-day (default). 6-day uses 240-day threshold for a partial year; 5-day uses 190 days (Section 2A(2)(a)(i)). Path: Exit > Manage > Finances > Review & Finalize > Others > Gratuity > "Organization is eligible for gratuity under the Payment of Gratuity Act". [47058215233425]
- Labour Codes: fixed-term employees get gratuity after 1 year; Keka said automation of that eligibility was "expected by December" (article Upd 2025-12-03); currently monitor manually. [41464340017937]

### NPS and employer contribution limit (₹7.5 lakh)
- If NPS is the system-defined Contribution component, employer PF + NPS are pooled for the ₹7.5 lakh limit (e.g., PF 8,00,000 + NPS 1,00,000 = 9,00,000; ₹1,50,000 taxable perquisite). If NPS is set as an Allowance under Exemptions, it is treated separately, so only ₹50,000 is taxable. Behaviour depends on configuration. [50940380166417]
- 17(2)(viii) = annual accretion on employer contributions above ₹7.5 lakh (Rule 9D); 17(2)(iii) = ESOP/sweat equity at FMV minus amount paid, taxed at allotment; startup TDS deferral under 192(1C) mentioned. Note: Income-tax Act 2025 replaces 1961 Act from 1 Apr 2026. [52885259615761]
- Statutory Bonus (Payment of Bonus Act) is not covered in any part C article.

### Leave encashment at exit
- F&F > Page 1 > Leave > Leave Encashments > "Exclude from exemptions" makes encashment fully taxable. Article cites 12 paid leaves for 240+ days worked. [39946655684241]

### Labour Codes 2025 guide (effective 21 Nov 2025)
- Wages must be at least 50% of remuneration (Basic + DA + Retaining Allowance); excess allowances added back; affects PF, gratuity, overtime, bonus, leave encashment. Deductions max 50% of wages (some recoveries up to 75%). Keka asks admins to validate structures themselves (Salary Structures; Import Salaries with Effective dates). No automatic 50% check described. [41464340017937]
- Other points: appointment letters for all (via Onboarding offer templates); PF/ESI extend to fixed-term, contract, gig workers; national floor wage; OSH 8 h/day, 48 h/week, 4-day weeks up to 12 h/day, overtime 2x (Time & Attendance > Overtime > Pay codes); IT/ITES wages by the 7th (change pay schedule); equal pay via Compa Ratio report (Payroll > Analytics > Employee Competitiveness); standing orders for 300+ employees; health check-ups for 40+ in some states. [41464340017937]

## 18. Income tax setup

### Tax regime
- New regime is the default for all employees; they can opt for old. [39946625948305]
- Admin individual update: Payroll Admin > Operations > Tax Regime & Financial Details > Income Tax Regime of Employees > pay group + FY > Run > Update. Bulk: Update IT Regime in Bulk (Excel, preview errors, Complete). The same list shows each employee's regime with filters. [39946625948305] [39946691850001]
- Employee self-switch only if allowed: Pay group > Taxes and Deductions > Update Tax Regime > "Allow employees to change the tax regime" + cut-off dates for existing and new employees. Unchecked = only admins can change. Employee path: My Finances > My Pay > My Salary > Income Tax Computation > Click Here > Switch to New/Old. [39946482918673] [39946668931729] [39946625948305]

### Components and taxability
- Component flag "This component is tax exempted (non-taxable)" (old regime) plus "This component is also exempted under New tax regime" (Rule 2BB(3) items: children education, transport, special compensatory allowances); disclaimer shown. Only allowances, reimbursable components or deductions can be new-regime exempt. [39946721916817]
- Earning Section dropdown on Recurring Allowance, Ad-hoc Allowance, Recurring Reimbursable: Section 17(1) Salary (default) or 17(3) Profits in lieu of salary. Not on Deduction, Reimbursement, Earned Bonus. Value kept when moved from global to pay group. [41743176157073]
- Components "Paid outside the annual salary" now have "Include this component in Tax computations" (default ticked). Included ones show as "Gross earnings outside annual salary" on the Income Tax page, payslip Income Tax Addendum, annual cost reports, Form 16 salary annexure, F&F page 2, 24Q Annexure 1 and 2, and computation PDF under 17(1). [42748406580625]
- TDS can be disabled for a custom salary structure (toggle "Tax Deducted at Source (TDS)"); range-based structures do not allow disabling TDS. [39946557736465]
- Flat TDS for consultants/contractors: custom salary structure > "Deduct flat income tax based on the formula below" > Add Formula (article cites flat 10% under 194J/194H/194D). [39946565969553]

### Declaration windows and cut-offs
- Pay group > Taxes and Deductions > Income Tax > three dots > Update IT Declaration Due Date. Settings: Monthly Start Date and Monthly End Date (window each month; may be same day, end not before start); Yearly Cut-off Date; separate rule for joiners after the FY cut-off (max days from date of joining, last date); "Require approval for changes before the cut-off" (on = admin approval needed; off = auto-approved); "Allow declarations after the cut-off" (with approval if on); declaration reminder emails; "Employees are required to submit proof of IT declaration" with proof cut-off date. [39946695482641] [39946614700689]
- Approval/rejection emails go daily at 4 PM IST (after 4 PM = next day). [39946695482641]
- Proof cut-off effect example: proof cut-off 15 Feb means only declarations up to 31 Jan count; later ones need proof approval for that month. [39946695482641]
- To approve declarations without proof, uncheck "Approval is required for IT declaration". To block declarations, set cut-off to a past date and untick "allow after cut-off". [39946715234321] [39946614700689]
- Reminder triggers: Global Settings > Communications > Payroll > Declaration Cutoff Reminder, Declaration Proof Cutoff Reminder; sent 7 days before due dates; conditional criteria (data point, operator, value) and Send Email actions with custom subject/body. [39946695482641] [39946688315153]
- Hide specific deductions: Taxes & Deductions > Income Tax > three dots > Update Visibility of Investment Deductions (toggle each, or Hide Declarations for many). [39946524385297]

### Employee-level lock and unlock
- Payroll Admin > Operations > Income Tax Declarations > Manage IT Declaration Due Date on Employee Level / Manage Proof Submission Due Date on Employee Level. Lock or unlock selected employees, optional email. Also from Profile > Finances > Manage Tax > Declarations (three dots on each card). [39946718427793]
- Rules: declarations cannot be locked while the pay group monthly window is open; unlock needs a new due date (auto-lock on that date) not beyond next month's window start; unlocking declarations also unlocks proof (if locked) until auto cut-off; proof cannot be locked before the FY proof cut-off; unlocking proof does not unlock declarations. Use cases: new joiners, re-upload after rejection, exiting employees. [39946718427793]

### Employee declarations (My Finances > Manage Tax)
- Declaration tab: My Declarations (sections, declared, accepted amounts, status), sections 1.5 Lac Deductions, Other Deductions, Tax Saving Allowances (e.g., LTA, mobile, food coupons), House Property, Income From Other Sources (category + amount). Edit Declaration > amount > upload proof > Save. Status column shows approval/rejection. [39946743856657] [39946622980881] [39946529079697] [39946700581265] [39946783409041] [39946540070801]
- Statuses: Approved, Automatically Approved (valid until cut-off), Denied. [39946562224529]
- Declared vs Approved: TDS uses declared amounts until proofs are reviewed (typically February), then approved only; statutory limits cap approval (example: EV loan declared ₹1,50,000, max ₹1,00,000 approved). Declared View and Approved View of the computation. Mandatory "Proof Cut-Off Date Is Arriving!" pop-up with "I Acknowledge" (cannot be dismissed otherwise). [43087286925713]
- Previous employment: listed as something employees declare ("Declare house property, other income, and previous employment"); Previous Income screen in Manage Tax is also used for ESI previous income. No detailed article on previous-employer fields. [39946743856657] [50941976604433]
- Admin on behalf: Profile > Finances > Manage Tax > Declaration > same sections > amount > Upload Document; only while the window is open. [39946562224529] [39946540070801]
- Bulk import: Payroll Admin > Operations > Payroll Imports > Import Investment Declaration (Excel template per pay group). [39946689058833]

### HRA and housing loan
- HRA exempt = least of 50%/40% of basic (metro/non-metro), actual HRA, rent minus 10% of basic (example result ₹8,000). View in Profile > Finances > Pay > Income Tax > Section B > Less: Allowance Tax Exemption > HRA > View Details. Old regime only. [39946531281681] [39946686498833]
- Add Rented Residence: From/To month, rent, address, city (dropdown), receipts/agreement; owner name, address ("same as rental" box), owner PAN or signed declaration (required if annual rent > ₹1,00,000 and no PAN). [39946531281681] [39946686498833]
- HRA Declarations setting (Other Settings > Miscellaneous Settings): Month-on-month or Annual; "Consider annual rent paid as INR 1,00,000 for HRA calculation" marks HRA as "System Calculated". [39946738614161] [39946553639953]
- Housing loan: 80EE and 80EEA under Other Deductions; 24(b) under House Property > Add Own Residence > Self Occupied / Let out / Both; fields loan purpose, interest, lender name, lender PAN, proof; let-out adds annual lettable value, municipal tax, unrealised rent. [39946663300753]

### Proof review and approval
- Payroll Admin > Operations > Income Tax Declarations Approvals > pay group + FY > Run; filters Location, Business Unit, Department, Employment Status, Cost Center, Proof Submission Status > Review Claims > Approve full, Reject, or enter lower amount and Approve. Download Documents for selected employees. [39946719540881] [39946571209617]
- An already-approved proof can be rejected later with reason and comment; employee gets an email; tax goes up. [39946625807761]

### Form 12BB
- Auto-generated from declarations. Employee: Manage Tax > Forms / Form 12BB tab > FY > Generate/Download. Admin: Profile > Finances > Manage Tax > Form 12BB. [39946656669585] [39946743856657]

## 19. TDS computation and overrides

### Computation views and reports
- Employee/admin: My Finances > My Pay > Income Tax > FY > download computation sheet. Monthly Income Tax Statement report (Payroll > Reports > Salary Reports > Income Tax Reports) per pay group, year, month with filters. [39946777431057] [39946500256401]
- Monthly Tax Deduction Details (Manage Tax > Declarations): red arrow = up, green = down; click for reasons (salary revision, ad hoc/bonus, rejected claims, regime change). Captured only after finalisation when tax differs from previous finalised month; every rollback/re-finalise logged; no change log for April (base month); component-level reasons only for privileged users. [39946613255825]

### TDS overrides
- Current month: Run Payroll > Overrides (PT, ESI, TDS, LWF) > TDS Override > Add Employee > amount + comment. Multi-month/annual: Payroll Admin > Operations > Overrides > TDS Override > pay group + FY > Add Employees > TDS Override Amount, Override Range, Comment; or Import TDS Overrides (Excel). [39946625235857]

## 20. Form 16

### Process
- Not generated by Keka from scratch; admins download Part A and Part B from TRACES (TAN login, Downloads > Form 16, KYC with or without DSC, Requested Downloads, bulk ZIPs, PDF converter utility with TAN as password, optional digital signature). [39946614310673]
- Upload in Keka: Payroll Admin > Form 16 > Upload Form 16 > Part A ZIP and Part B ZIP (signed PDFs). Rules: ZIP only; PDF names start with the 10-char PAN; PAN must match Keka. Optional Annexure (salary/allowances) and Form 12BA (perquisites). Failed-upload count shows reasons; re-upload replaces. [39946614310673] [47868825070481]
- Keka Document Signer (desktop app, Global Admins only; download link on Upload Form 16 page): Generate Form 16 > choose DSC > upload Part A then Part B ZIP (files directly in ZIP, PAN names; option "Upload Part B separately") > Generate merges, signs and auto-uploads. Troubleshooting: latest version, run as Administrator, DSC detected; ZIP must hold one PAN PDF per employee. [39946614310673] [48016590740241] [48016718485777]
- Release to employees by email or portal is named in the article goals but steps are not described. [39946614310673]
- Form 16B: not possible. [39946701836689]

## 21. Form 24Q, Form 26Q and challans

### Form 24Q
- Prereqs: challans, CSI file, company and responsible-person details. Payroll Admin > Income Tax & TDS Management (Form 24Q) > FY + quarter > per month Manage > add single/multiple challans: Minor Head Code, TDS Deducted On, Challan Number, Payment Date, BSR Code, bank/payment details; employees auto-mapped (map/unmap list). [39946687266193] [48016123531409]
- Generate Return Files: upload CSI; options "Include employees with zero TDS", "Exclude employees with zero gross earnings"; Deductor details (TAN, name, PAN...); Responsible Person (name, designation, PAN...); Save and Generate FVU (30-60 seconds); View Errors and regenerate. Outputs: FVU .zip, Form 27A, Form 24Q Annexure 1, .txt. Upload to TRACES manually, then Mark as Filed with Token Number and Receipt Number. [39946687266193] [48017124497681] [47989177814673] [48001717504529]
- Errors and fixes: invalid PAN; reverted exits; TDS shortfall after component changes post-finalisation; TDS greater than gross; warning file with FVU (same challan used across quarters, incomplete CSI e.g. T-FV-3141); employees auto-unmapped when Cess/Surcharge missing in imported payroll; "Payment/Credit/Debited should not be Zero" = unmap zero-tax employees via Edit Challan Details; challan tax mismatch caused by TDS overrides or splits across challans. [39946801597073] [39946666111249] [39946724763153]

### Form 26Q (contractor/vendor TDS)
- TDS Management (24Q & 26Q) > Form 26Q: legal entity filter (hidden if one Indian entity), FY, Q1-Q4. Needs at least one finalised payroll month in the quarter. TDS & Challans tab columns: TDS Through Keka, TDS Outside Keka, Total, Mapped in Challan, Balance Due, Manage Challans. Outside-Keka payees added singly or bulk import (name, PAN, nature of payment, amount, dates, TDS). Challans: no deduction date at challan level, no cess/surcharge. Generate Return Files with CSI > .txt via sandbox and FVU .zip. Generation History (who/when, download). Filed quarter becomes read-only. [41860787164433]
- Form 27Q is described as a form type only; no Keka support stated. [39946687266193]

## 22. Year-end and income tax return filing
- ITR filing not done by Keka; Tax Filing tab links to Cleartax, Quicko, Taxspanner ("File now"); Tax Saving Investment tab powered by ClearTax. [39946656445713] [39946743856657]
- Year-end flow in articles: proof cut-off (typically February) switches TDS to approved amounts; Q4 24Q; TRACES Form 16 upload/sign. [43087286925713] [39946687266193] [39946614310673]

## 23. Loans and advances

### Loan categories
- Path: Payroll > Loans > Policies & Settings > Loan Categories > Add Loan Category.
- Fields: Category Name, Icon, Colour, Description; one FAQ also lists a Category Code. Optional tick "Show Loan Description While Applying Loan" (employee sees description while applying).
- Perquisite tax: tick "Consider for taxability under interest free/concessional loan prerequisite", then enter the SBI rate of interest for a similar loan and the year from which that rate applies. The difference between the company rate and the SBI rate is treated as a taxable component.
- Edit: three dots > Update. Delete: three dots > Delete > Confirm.
- Src: 39946742065425, 39946692029201 (Upd 2025-10-14), 39946677919889 (Upd 2025-12-26)

### Loan policies (eligibility, approval chain)
- Path: Payroll > Loans > Policies & Settings > Loan Policies > + Add Loan Policy. Name and Description.
- Eligibility: "Employees are Eligible for Loans After" either Probation Period or N days from joining; optional annual salary range; choose whether employees in notice period are eligible.
- Approval chain: pick roles as approvers; + Add New Level for multi-level. "Auto-approve and skip this level if no action taken in X days". Auto-approve if the role is not assigned to anyone, the person has not registered on Keka, or has left. Option to pause approver emails; requests show in the daily email digest instead.
- Per-category rules (policy > Loan Categories tab > + Add Loan Category > Setup Rules): default interest rate, Flat or Reducing; maximum number of EMIs; maximum months after disbursement before EMI starts; loan amount cap as % of annual salary or fixed value, whichever is lower; "Attachment is required when employee applies loan under this category". Update Rules / Delete via three dots.
- Clone: three dots > Clone > new name, choose which categories and rule settings to carry over. Edit and Delete via three dots. Policy > Employees tab lists assigned employees with search.
- Src: 39946742065425, 39946692029201, 39946677919889

### Assigning and unassigning loan policies
- Individual: profile > Job > Other > Loan Policy > edit. Choose "data correction" or "policy change", see Current Loan Policy, pick New Loan Policy, add comment, Update.
- Bulk: Employee Job Details import (Org > Dashboard (Summary) > Quicklinks > Import Employee Job Details, or Global Settings > Data Imports > Employee Job Details > Import New Data). Loan Policy column is a dropdown; blank keeps the current policy. Match Columns (ignore unwanted columns) > Preview Data (fix validation errors) > Complete.
- Unassign: profile > Job > Other > Loan Policy pencil > tick "Employee is no longer part of any loan policy" > Note > Update.
- Src: 39946712114321 (Upd 2025-12-18), 39946568684817, 39946574147473 (Upd 2025-12-26)

### Employee loan application
- Employee: My Finances > Loans > Apply New Loan. Enter Loan Category, Loan Amount, number of instalments/EMIs, EMI start date. Upload Document is mandatory (IDs, bills, proofs). View Details shows total repayable, total interest and EMI breakup. Apply.
- Email / in-portal notification goes to approvers. Status under Loan Request: Pending, Approved, Declined. Employee can edit or withdraw before any action is taken.
- Src: 39946832926993 (Upd 2025-10-14), 39946788009873

### Admin adding loans (individual, bulk, ongoing)
- Individual: profile > Finances > Loans > Loan Summary document icon (shows available policies) > + Add New Loan; or Payroll > Loans > + Add New Loan.
- Bulk: Payroll > Loans > Outstanding Loans > + Add New Loan > Import New Loans > select Pay Group > Download Excel Template > Upload.
- Ongoing/existing loans (disbursed and partly repaid outside Keka): + Add New Loan > search employee > enable "This is an ongoing/existing loan" > enter original amount and details > verify remaining schedule > Save. A loan policy must be assigned first. Edit or cancel only before repayments start in Keka. Bulk: Loan Import > Loan Type = Existing/Ongoing Loan.
- Disbursal outside payroll: Outstanding Loans > Edit > Disbursal Mode = Outside Payroll > Update. Only possible if no EMI has been deducted yet.
- Src: 39946659907601, 39946532670609 (Upd 2025-12-26), 39946757543441 (Upd 2025-12-21), 39946705615889 (Upd 2026-01-03)

### EMI changes: skip, foreclose, category-wise EMI
- Skip EMI: Outstanding Loans > loan In Progress > View > "Click Here" ribbon > Change Term or Override Loan for Upcoming Payment > Skip EMI > choose Increase the EMI Amount or Extend the Number of EMIs > optional comment > Save. Article notes skipping may add interest or fees.
- Foreclose: same window > Prepay Balance > Prepay Complete Balance (Foreclosure) > Repayment Mode: Salary Deduction, Bank Transfer or Cheque > Save.
- Category-wise EMI: from the September 2025 payroll cycle the single "Loan EMI" component was replaced by one EMI component per loan category (e.g., Personal loan EMI, Medical loan EMI, Housing loan EMI, Education loan EMI). Shows on Pay register, Payslip and Payroll run reports. With one category, a single line named after that category.
- After the change customers must: map new EMI components in Payroll Admin > Accounting > Integrations > Account Mapping (Tally / Zoho Books / Xero for GCC); add GL codes to new components if used in journal reports/APIs; adjust custom component order (Settings > Pay Group > Salary Components); update downstream reports/APIs that filter on component names. Ad-hoc deductions with the same name as a loan category can break payroll; rename them first.
- Src: 39946655172369, 39946657321617 (Upd 2025-12-26), 39946816886033 (Upd 2025-10-14)

### Loan troubleshooting: wrong deduction month / disabling payroll
- Article titled "Why did a loan deduction start in the incorrect payroll month?" actually explains that payroll cannot be disabled for an employee with pending payroll transactions (bonus, one-time payments, ad-hoc payments, deductions, adjustments). Fix: Payroll > Payroll Admin > Payroll Status > employee > remove wrong pending entries or process them > Disable Payroll.
- Src: 50943722901777 (Upd 2026-09-16)

### Leave advance policies (GCC-style annual leave advance)
- Leave Advance Policies can be assigned per employee so the right policy is fetched automatically at leave advance approval.
- Individual: Employee Profile > Job Details > Other > Leave Advance Policy field > Save. Bulk: Payroll > Payroll admin > Payroll Imports > Import Leave Advance Assignment > template > upload > review > complete.
- Related video stub: Annual Leave Advance in GCC countries [39946882857361].
- Src: 47909086173713 (Upd 2026-06-24)

### Loan reports
- Payroll > Reports > Salary Reports > Loan Reports: Outstanding Loan Report, Cleared Loans, Loan Requests. Outstanding = original amount minus EMIs repaid. Filters Pay Group, Business Unit, Location, Cost Center. Download Excel or PDF.
- Since March 2026 every loan export has an Employee ID / Employee Number column; if missing, the cell is blank and the row stays. No change to filters or sorting.
- Src: 39946666780817 (Upd 2026-04-10), 39946530649745 (Upd 2026-04-16), 45731170714641 (Upd 2026-04-16)
- Stub articles: 39946889095953 (foreclose video), 39946869013137 (skip EMI video), 39946897213969 (outstanding loans video).

## 24. Perks, component claims, reimbursements and flexi benefits (FBP)

### Perks (perquisites): setup
- Path: Payroll > Benefits > Perks > Add Perk. Examples given: company car/transport, meal card, skill development reimbursement.
- Fields: Name, Description, Recurring (every pay cycle) or Ad-hoc (on demand), Perquisite Category from pre-configured list.
- Tax: "Is this a taxable perquisite as per income tax rules?" Yes/No. Who bears tax: Employer or Employee. If employer bears tax, a checkbox excludes the tax under section 192(1A) from the employee's income tax calculation.
- Show monetary value to employees: Yes/No (e.g., hide if non-taxable or employer pays the tax).
- Value: Fixed amount for all (plus taxable amount); Formula-based (from salary components, separate formula for value and taxable amount); or Individual employee value.
- Proration on payable days (mid-month join/exit, LOP). Enabling proration later only affects unprocessed pay cycles.
- Edit > Update & Continue. Cannot delete a perk that is assigned; end assignments first.
- Perks cannot be shown in the pay register.
- Src: 39946757222289 (Upd 2025-12-21), 39946653929105 (Upd 2025-12-24), 39946721353361; video stubs 39946865680529, 39946879146001

### Perks: assigning
- From profile: Finances > Pay > Salary Timeline > salary card three dots > + Add Perk > Perk Type > Amount / Taxable Amount (if employee-level) > Effective from > Save. Cannot pick a date in a month already processed.
- From Perks: Payroll > Benefits > Perks > Employee Assignment > +Assign Perk.
- Bulk: Employee Assignment > Bulk Assign Perk > Pay Group > template (Employee Number, Name, Perk Type, Amount Given, Taxable Amount) > upload > match > preview > Confirm. Bulk only assigns new perks, cannot update existing. For fixed/formula perks leave amounts blank; entered values are overwritten.
- End: Employee Assignment > Action > End Assignment (stops future payment).
- Src: 39946713478929 (Upd 2025-12-18)

### Component claims (reimbursable components) and approval
- Reimbursable salary components (fuel, internet, mobile...) need bills to be paid / tax exempt. Employee: My Finances > Reimbursements > Component Claim > choose component > Add Claim > upload proof, amount, remarks > submit.
- Admin: Payroll > Approval > Component Claims > Pending > Review. Can change Payable Amount and Payable Payroll Month, view attachments, comment, Approve Claim or Reject. Approved tab lists history. Rejected tab (filters Pay Group, Component, Financial Year) allows re-review and approval.
- Claims can have their own approval chains; Payroll Admin or Global Admin approves.
- Src: 39946864914577 (Upd 2025-12-22), 39946699094417 (Upd 2025-12-21)

### Reimbursement vs reimbursable components; separate payslips
- "Reimbursement" components (fuel, car, internet/telephone, driver) are not treated as taxable income, not reported to IT department, not on Form 16. Keka says it does not recommend them because of possible compliance issues.
- When a reimbursement is paid, a segregated payslip is generated (regular earnings and reimbursements in separate sections). Employee: My Finances > My Pay > Payslips; download option appears only in months with reimbursement paid.
- Unclaimed reimbursement amounts are paid as taxable income under Special Allowance.
- Pay a reimbursable component outside payroll: Pay Group > Configure > Salary Components > Recurring or Ad hoc > filter Reimbursable > Edit > "Pay this component outside regular salary of employees" (separate payment statement); for tax-exempt ones, option to hide from payslip and exclude from gross earnings.
- Src: 39946778649489 (Upd 2025-10-14), 39946523835281 (Upd 2026-01-03); video stub 39946905492881

### Flexible Benefit Plan (FBP)
- Mark component: Pay Groups > Configure > Salary Components > Recurring > Edit > "This component is part of Flexible Benefit Plan (FBP) Bouquet of Benefits (BoB)". Then Salary Structures (Range Based or Custom) > +Add Component > enable "This structure is eligible for Flexible Benefit Plan (FBP)".
- Employee: My Finances > My Pay > Flexible Benefit Plan > Add FBP > amount per eligible component. Shows as Tax Exempted in income tax computation.
- Window rule: FBP can be added only at start of the financial year, on joining, or at salary revision; no other changes allowed.
- Even after an FBP declaration, the reimbursable component must still be claimed (with proof) to be tax-exempt.
- Src: 39946665439249 (Upd 2025-12-22), 39946660095761 (Upd 2025-12-24)

### Components outside annual salary (over and above CTC)
- Pay Group > Salary Components > Recurring > Edit > "Pay this component outside the Annual Salary of an Employee".
- Dec 2025 / Jan 2026: new component setting "Include this component in Tax computations" (on by default). Included components show on the Income Tax page as "Gross earnings outside annual salary", and flow to pay register, payslip Income Tax Addendum, annual cost reports, Form 16 salary annexure, F&F statement page 2 and F&F screen field, 24Q Annexure 1 and 2 totals, and the tax computation PDF under section 17(1).
- Offers (Jan 2026): Offer Letter Generation > Component Override can override both regular and Over & Above components.
- Src: 39946692241553, 44235579441681, 44249064565649, 44257590136721 (all Upd 2026-02)

### Ad-hoc payments, deductions and their tax
- Create: Payroll > (country) > Settings > Components > Ad hoc Components > Add Adhoc Allowance > Name > Add Allowance.
- Use in run: Run Payroll > Reimbursement, ad hoc payment, deduction > skip steps 1-2 > Ad hoc payments > + Add Employee > Adhoc Payment Type, Amount > Save and Continue.
- Tax: via Pay Group > Salary Components > Ad-hoc Components > pen > "Do you want to pay this component separately?"; or Settings > Components > Ad-hoc > pen > Income Tax Section and Section Maximum Limit. Dustbin deletes.
- Src: 39946569613457 (Upd 2025-12-24), 39946573407249 (Upd 2026-07-07)

### Bonuses (create, pay, partial, outside payroll, tax)
- Bonus Type: Settings > Components > Ad hoc Components > dropdown Add Bonus > name, description.
- Assign: (1) Run Payroll > Bonus, Salary Revisions & Overtime > Import Bonuses (template: Employee Number, Name, Bonus Type, Amount) > Pay Action; (2) Payroll Admin > Operations > Payroll Imports > Import Bonuses with Payout Date; (3) profile Finances > Pay > Salary > three dots > + Add Bonus (amount, payment status, payout date). Adding a bonus increases annual CTC.
- Edit: expand salary timeline > three dots > Edit Bonus (type, status, payout date) or Update amount as "Correction of amount" vs "Revision of amount". Paid bonuses cannot be edited (only View History). Delete one: three dots > Delete Bonus; bulk: Payroll Admin > Operations > Overrides > Bulk Delete Bonus.
- Partial: Run Payroll > Bonus... > Pay Action = Partially Pay > amount or % > remainder Carry Forward or Void.
- Outside payroll: add/edit bonus as "Paid in the past (Outside Keka Payroll)" with optional "Include in Tax Calculation", payout due and paid on dates; in a run choose Pay Action "Pay Outside Keka Payroll"; bulk "Import Bonus with Action". Permanent: Miscellaneous Settings > tick Bonus = separate statement, still processed with payroll finalisation.
- Bonus TDS settings (Miscellaneous Settings > Additional): "Do you consider bonuses with future payout dates for Projected Tax Calculation?" Yes = include when added. No = include only when paid, then "Do you deduct total payable tax on bonus in the month it is paid out?" Yes = full TDS that month, No = spread over remaining months.
- Reports: Earned Bonus Report (Payroll Run Reports), Bonus Status Report (Pay Group and Date Range mandatory), Current Salary Structure with Bonus.
- Src: 39946536777873, 39946615327505, 39946663553809, 39946530361105, 39946564179857, 39946581023249, 39946499081745, 39946623256593, 39946802905617, 39946617273617, 39946622006929 (Upd 2025-12 to 2026-07)

### Salary revisions and promotions from performance reviews
- Perform > Review cycle > Salary & promotion tab (Aug 2025). Configurable recommenders and approvers per cycle; managers recommend salary (amount or %), bonus, promotion (title/grade/level, effective date); approvers Approve or Send back; Payroll Admin finalises, which updates employee Finance and Job tabs; letters generated from templates and published.
- Performance admins see only % change by default; global admin can grant pay visibility in Roles > Permissions.
- Src: 39946861817489 (Upd 2026-01-06)

### Payroll approval workflow (maker-checker)
- Payroll > Settings > Approval Workflow, toggle on/off. + add rule: All/Any conditions on Department, Job Title, Location, Pay Group, Annual Salary, Legal Entity, Business unit, Worker Type, Cost Center, Pay Grade, Pay band, Bonus amount; IS / IS not, numeric IS between / Greater than / Less than. Approval chain by roles or named employees, multi-level.
- Rules ordered by drag; first matching rule wins, later rules skipped. Activity log per rule.
- On a matching salary revision a pop-up requires a reason; Send for Approval; change not effective until approved; approver gets inbox notification, approves or rejects with comment.
- Src: 39946720810641 (Upd 2025-10-15); stub 39946882098193

## 25. Expenses paid through payroll

### Employee expense claims and advances
- Me > Expenses & Travel > Create Expense Claim / + Add an Expense: category, date(s), amount, receipts, notes. Request Advance tab: amount, purpose, documents.
- Receipt formats PDF, JPG, JPEG, DOC, DOCX, XLS, XLSX, XPS, HEIC, PNG; limit 20 MB.
- Pending claims can be edited, deleted, or claim form downloaded. After approval or payment, no edit/cancel; view/download only. History shows status and whether reimbursed.
- Claim form download: Me > Expense & Travel > Pending Expenses > claim in process > three dots > download claim form.
- Mobile: Finances > Expenses > Add/Claim: Expense or Advance Request (travel ticket, accommodation or cash advance); Claim Now or Save; Pending and Past claims tabs.
- Src: 39946848733329 (Upd 2025-10-14), 39946846350865 (Upd 2025-12-22), 39946819443345

### Fuel / mileage claims
- Three methods depending on config: odometer start/end readings; manual distance; auto distance from mobile clock-in/clock-out locations (select recorded trips). System calculates distance and amount. Save Expense > Submit Claim.
- Src: 39946850579985 (Upd 2025-10-14)

### Admin: payment mode
- Org > Expense & Travel > Expenses > Pending Approvals > tick next to claim > pick new payment mode in dropdown > Approve. Mode can be changed only before approval.
- Src: 39946617203729 (Upd 2025-12-24)

## 26. Full and Final settlement (F&F)

### Where and steps
- Org > Exits > Exit Process > Exits in Progress > Manage > Finances > Review & Finalise (Review and Finalise Payables).
- Leave (left menu): leave encashment. Others: enable Gratuity, One-time payments, Any other settlement amounts, One-time Deductions (+Add: Deduction Type, Amount, Comment). Save & Continue / Save & Next, then Page 2 Finalise.
- Settlement month: Finalise step > Payable Summary > Manage > Settlement Date (allows for 30-45 day clearance after LWD).
- F&F statement: Page 2 Finalise > bottom > Download F&F Statement.
- Src: 39946616766993, 39946626357521, 39946498257809, 39946614969873 (Upd 2025-12-23)

### Leave encashment
- Policy: Payroll > Settings > Leave Encashment > Add Encashment Policy > Name > per-day value as fixed amount or formula using + Existing Salary Component > Save. Edit, Set as Default, Delete via three dots.
- F&F encashment days are limited to the employee's available leave balance. Ad-hoc payment cannot be used to pay extra days as encashment (it would not count for leave encashment tax exemption). To pay more days: move LWD to today/future (reactivates employee), update leave balance in Employee Profile > Leave, verify, set LWD back, then encash in F&F. Only if employee is genuinely eligible.
- Src: 39946525441553 (Upd 2025-12-21), 39946735978001, 50940596467473 (Upd 2026-09-16)

### Notice period buyout
- Payroll > Settings > Notice Period Buyout > Add Buyout Policy > Name + Calculation Expression (per-day value) using salary components.
- Src: 39946625068945 (Upd 2025-12-23); stubs 39946786281617, 39946888751249

### Gratuity
- Enabled in F&F under Others > Gratuity.
- Fixed-term employees eligible after 1 year of continuous service (labour codes; Dec 2025).
- Work Week for Gratuity Calculation (May 2026): 5-Day or 6-Day (default). 6-day uses 240-day threshold for counting a partial year; 5-day uses 190 days. Nav: Org > Exit > Exit Process > Employee > Manage > Finances > Review & Finalize > Others > Gratuity.
- Gratuity Report: Payroll > Reports > Salary Reports > Payroll run Report > Gratuity Report.
- Src: 39946616766993, 44235357591441, 48576699059345 (Upd 2026-07-09), 50488131086097 (Upd 2026-09-03)

### Statutory items in exit payroll
- PT during exit (Jan 2026): auto-calculated by PT frequency and exit month. Half-yearly: exit in contribution month = wages of period, slab, full PT deducted; exit before contribution month = PT still deducted by default (config control "may be introduced"). Monthly: wages to exit date, slab, remainder adjusted in final run.
- Override ESI and LWF in F&F: video stub only.
- Src: 44249456585617 (Upd 2026-02-26); stub 39946874441745

### F&F resettlement (post-exit corrections)
- Dec 2025: create additional F&F settlements for exited employees without reopening the original. Include pending bonuses (pay full, partial, void), ad-hoc payments (name, amount, taxable flag, notes), ad-hoc deductions, TDS. Separate F&F statement; original untouched.
- TDS auto-calculated on mapped payroll month; override needs a reason (logged). Feb 2026: automated TDS on resettlement; Projected Amount (Interim) now shows "Auto Calculated" instead of INR 0.
- Src: 44234070340113 (Upd 2026-09-02), 44621816474513 (Upd 2026-03-24)

### Backdated exit after payroll processed
- If payroll is already processed past the needed LWD, exit cannot be started from the profile; use Exit > Import > Exit Import with the backdated LWD. No rollback needed.
- Src: 50941349030673 (Upd 2026-09-16)

### F&F report
- Payroll > Reports > Categories > Full and Final Settlement Reports > Employee Full and Final Settlement Report > Paygroup, Date Range > Run > download.
- Src: 39946553487377 (Upd 2025-12-24)
- Stub articles: 39946888315153, 39946868820753, 39946868542481, 39946905415569.

## 27. Payroll reports and analytics

### Reports hub
- Payroll > Reports. Pick report, filters (Pay Group, Remuneration Type, Currency, Employment Type, Job Title, Department, Location, Cost Center, Business Unit), Run, download. Required fields vary by report.
- Src: 39946740064913 (Upd 2026-11-06)

### Standard reports listed in articles
- Payroll Reports: Current Salary Structure (Pay Group, Remuneration Type, Frequency), Current Salary Structure with Bonus, Current CTC, Financial Information (bank/payment details), Salary Revision Report (previous vs revised; column visibility via three dots), Bonus Status Report.
- Payroll Run Reports: Employee Payroll Status Report (executed, payout on hold, processing on hold), Monthly Cost Report (Pay Group, Year, Month mandatory; Excel), Earned Bonus Report, Gratuity Report.
- Income Tax Reports: Proof Submission Report (filters incl. Proof Submission Status), Previous Employment Report, Annual Income Tax Detailed Report (FY mandatory).
- PF Statutory Forms: PF Monthly ECR (Establishment ID, ECR V2 or Arrear ECR; Excel/PDF/Text), PF Admin Charges Report (0.50%, min Rs 75/month non-functional, Rs 500/month others; Text/Excel/PDF).
- YTD Reports: All Employee Salary YTD Report (from/to year and month).
- Component Claim Reports per component (e.g., Food), Loan Reports, Full and Final Settlement Reports.
- Compliance Reports > Compliance States/Acts (state and act-wise). Since Mar 2026, zero-record filters show an empty state with "Download Empty Report" (headers only) or Go Back.
- Src: 39946618929937, 39946622006929, 39946570565649, 39946560711313, 39946567646225, 39946617273617, 39946654181265, 39946659204241, 39946802905617, 50488131086097, 39946625479953, 39946618749585, 39946570543889, 39946688739345, 39946547155473, 39946631263505, 39946586050449, 39946558600849, 45731492723217

### Pay register
- Run Payroll > month > Pay Register > filters (Business Unit, Cost Center, Location, Department, Worker Type, Status) > Run. Click any component for calculation breakdown: configuration, configured vs earned, LOP/attendance impact, statutory basis.
- Customise per pay group (Miscellaneous Settings > three dots > Customize Pay Register, or icon on pay register): drag fields, live preview. Fixed: Employee Number, Name, Month, Payable, Salary Components; component order only via Component Ordering; Employee Details card locked; Remuneration Details and Business Unit reorder-only; changes apply retroactively to all months; perks cannot appear.
- May 2026: option to show Outside-CTC employer contributions (PF Employer, PF Other Charges = admin + EDLI, ESI Employer, LWF Employer) as columns; count in Total Outside Amount and Total Payroll Cost, not Total Contributions; default Hidden.
- Src: 39946692097937 (Upd 2026-01-08), 39946721353361 (Upd 2025-12-22), 47863734574737 (Upd 2026-06-18)

### Custom Report Builder
- Payroll > Reports > Create Custom Report: Report Type > Data View and fields > Filters, Grouping, Aggregations > Save Report (reusable). No setup or migration needed.
- Src: 49941067506833 (Upd 2026-08-18)

### Payroll Analytics
- Employee Competitiveness: search employee, peers in similar role, compare up to 3; job details, pay breakdown (Fixed, Bonus, Contribution, Other), Compa-Ratio = salary / range midpoint, Penetration Ratio = (salary - min) / (max - min); status Good / Can be improved.
- Budget Estimation: New Budget > currency > per opening Department, Job Role, min/max experience, number of openings (only existing values) > Estimate Budget; pencil for manual budget split evenly; Save as Report; Increase in Budget by Department (existing, estimated, variance %); saved reports PDF, rename, delete.
- Compensation Cost comparison: FY and currency; compare within one dimension only (Business Units, Locations or Departments); primary + up to 2 secondary (max 3); headcount, gender, planned cost pie, monthly avg, planned vs actual variance, departments per location.
- Geographical Differentials: per location and configured currency; salary distribution bar with gender, experience pie, left panel (address, headcount, % workforce, avg experience, avg age, department headcount); PDF export.
- Src: 39946630066193, 39946750081937, 39946698983185, 39946721899665 (Upd 2025-12-21)
- Stub articles: 39946921495057, 39946908100369, 39946921471505, 39946870042641, 39946880072209, 39946946057361, 39946889835665.

## 28. Employee and mobile payroll self-service

### My Finances (web)
- Summary: Payment Information (mode; bank name, account, IFSC, name if bank transfer), Identity Information (PAN etc.), Statutory Information (PF, ESI, PT, LWF).
- My Pay > My Salary: current compensation and bonuses (type, status, amount, due date), Salary Timeline of revisions, Salary Breakup overlay. Pay Slips: year dropdown, month, download.
- Src: 39946862789265, 39946714286481

### Tax (employee)
- My Finances > My Pay > Income Tax: computation download; uses declared amounts even if not yet approved; regime Old/New with switch if allowed; Net Taxable Income, Gross Tax, Surcharge & Cess, Net Tax Payable, paid so far, remaining; month-wise TDS.
- Manage Tax > My Declarations: per section Edit Declaration > amount > proof > Save. Income From Other Sources; Previous Income for mid-year joiners; Form 12BB download; Tax Filing and Tax Saving Investment tabs with ClearTax.
- Dec 2025 improvements: declared vs approved shown separately; reasons for partial approval (limits, invalid proofs, regulatory); Declared View vs Approved View toggle; during approval month (typically February) mandatory acknowledgment pop-up about proof deadline and TDS impact.
- Src: 39946840634769 (Upd 2025-10-14), 44235057932561 (Upd 2026-02-26)

### Mobile app
- Finances tab: Salary > My pay (salary, annual breakup, growth timeline; View My Financial Information; View payslip; "Protect Sensitive Salary Data" toggle) and Manage Tax (declare, projected tax, upload proofs, track approvals); Expenses (see expenses section).
- Contractors (Feb 2026) see fixed compensation and revisions on My Pay.
- Src: 39946819443345, 44651123269521

## 29. Troubleshooting

- Zero payable days: payroll enable/disable now has effective dates (disable sets pay group end date = last processed month end; enable starts from current pending month). Check salary structure dates and Payroll Admin > Operations > Employee Pay Group Details; if still zero, roll back before the end date, disable then re-enable Pay status, reprocess. Only for tenants with the pay groups add-on. [39946775622289]
- Imported salary discrepancies: Keka settings apply only to payrolls processed in Keka, not imported data. If imported gross includes employer PF, subtract employer PF per month, then process and check old-regime tax. With "Hide PF in payslips" this can make payslip values differ from calculations. [39946821583249 (Upd 2026-08-20)]
- Reducing components for ESIC: edit component in Pay Group > Salary Components; guide tells users to use browser DevTools Network tab ("all" XHR response) to find component identifiers. [39946821612433]
- Email failures: Amazon SES; failed address suppressed till midnight (1st), 3 days (2nd), permanently (3rd). Org > Employees > Logins > Login Registrations > three dots > Email History > RAW Response; whitelist kekamail.com; unblock from same menu. [39946764323985]
- App not loading: whitelist cdn.kekastatic.net; test page https://cdn.kekastatic.net/test/index.html. Keka support will not fix customer firewall issues. [39946762475409]
- Improved payroll error messages (Oct 2025): each error says what, why, how to fix, with quick links; payroll stops if statutory, bank or component data missing. [44226403517841]
- Disable payroll blocked by pending transactions: see Loans section. [50943722901777]
- Stub articles: 39946868076561 (aborted payroll errors), 39946905785105 (TDS INCOME TAX MISSING after override).

## 30. Release notes 2025-2026 (payroll-related)

- 2025 Aug: Perform salary revisions and promotions from reviews, auto-update Finance/Job tabs, letters [39946861817489]
- 2025 Sep: Category-wise loan EMI components replace single Loan EMI [39946816886033]
- 2025 Oct: Payroll improved error handling with fix links [44226403517841]
- 2025 Dec: F&F resettlement, additional settlements after exit [44234070340113]
- 2025 Dec: Components outside annual salary included in income tax computation [44235579441681]
- 2025 Dec: Gratuity for fixed-term employees after 1 year [44235357591441]
- 2025 Dec: IT declarations: declared vs approved, partial approval reasons, dual views, cut-off acknowledgment [44235057932561]
- 2026 Jan: Outside salary components in tax, pay register, Form 16, 24Q, F&F (India) [44249064565649]
- 2026 Jan: Override Over & Above components in offers [44257590136721]
- 2026 Jan: Custom payslip heading and section names (Payslip Settings) [44257945137169]
- 2026 Jan: EDLI exemption in PF settings, removed from structure, payroll, reports, ECR [44257729763345]
- 2026 Jan: PT auto deduction during exit by frequency [44249456585617]
- 2026 Jan: Transactions Report for Check payments (US) [44248592742801]
- 2026 Jan: Automatic bank NOC handling (US) [44258020328081]
- 2026 Feb: Tax Declaration API: housing (rented/owned) and other income, TDS/TCS [44586237822481]
- 2026 Feb: Contractor fixed compensation (fixed or varying per run), no attendance dependency, mobile view [44651123269521, 44614003552785]
- 2026 Feb: Automated TDS during resettlement [44621816474513]
- 2026 Feb: Bank account verification controls (US) [44617672877201]
- 2026 Feb: Exit Settlement v2 for US employees [44619595970961]
- 2026 Feb: Past payroll import validations / pay schedule (US, Check) [44619982267537]
- 2026 Feb: Off-cycle payroll v1.1 (US) [44616102534033]
- 2026 Feb: WPS files for RAK Bank, Commercial Bank of Qatar, ANB, ENBD, HSBC (GCC) [44621463330065]
- 2026 Mar: Employee ID in loan reports [45731170714641]
- 2026 Mar: Empty state for compliance reports [45731492723217]
- 2026 Mar: Kerala IT/ITES LWF fixed Rs 100 + Rs 100 option (Paygroup > Filing Details > LWF) [45730729246097]
- 2026 May: Gratuity 5-day / 6-day work week (190 / 240 days) [48576699059345]
- 2026 May: Last Claim Date anchor for Air Ticket Policy (GCC), bulk import, auto-update [47862424718993]
- 2026 May: Pay register columns for Outside-CTC employer contributions [47863734574737]
- 2026 Aug (article): Custom Report Builder in Payroll [49941067506833]
- Non-payroll items also in the input: Engage award programs [42671874316433], pulse surveys for small teams [39946800652817], include/exclude filters (alpha) [48867776767377], candidate portal recruiter contact [48302389016081], flexible goal alignment [52856385283473].

## 31. What Keka's product page claims [marketing]
- Source: https://www.keka.com/payroll-software (read 14 Dec 2026).
- Statutory: automatic PF with ECR-ready reports; ESI eligibility, wage threshold and contribution checks; state-specific PT rules and filing reports; TDS with quarterly reports; Form 130 (formerly Form 16) from payroll data; LWF by state rules. Claims coverage of 28 states and 8 union territories. [marketing]
- AI pre-run checks that flag wrong hours, missing deductions and outliers; partial corrections, bonuses or missed payouts without rerunning the full cycle. [marketing]
- Maker-checker and configurable approval layers for salary changes, deductions and payouts; multi-entity payroll; expense reimbursements through regular or off-cycle runs. [marketing]
- Global payroll for foreign subsidiaries, Employer of Record and managed payroll services. [marketing]
- Volume claims: 12,000+ companies run payroll; "5,000+ payslips in under a minute"; SOC 2, ISO 27001, GDPR; 100+ integrations in the marketplace. [marketing]
- The page does not mention bank payout integration or Full and Final settlement.

## 32. Gaps and not possible: setup, run, salary and payslips
- Cannot change legal entity of a pay group after creation. [39946630038673]
- Cannot change start month/end date after payroll has run (fully editable only for new pay groups). [39946711740177]
- 29th/30th cycle dates not available. [50940843159313]
- Cannot edit predefined component taxability/limits. [39946630038673]
- Payslip layout is per pay group only, not per employee. [39946693221649]
- Cannot pick specific arrear months. [50939515049105]
- No auto adjustment of revised CTC to an FY target. [50943556378513]
- No negative net pay display. [39946687979153]
- Cannot delete a value through investment declaration import. [39946667250833]
- Cannot add new bonuses inside an off-cycle run; expenses and F&F read-only there. [39946812385681]
- Cannot delete an off-cycle once payment started. [39946785501073]
- Rollback is irreversible; imported payroll data delete only via Support. [39946617919249]
- Cannot delete exported Zoho JVs. [39946770475153]
- Cannot change remuneration type with pending/held payments; hourly to monthly not within same period. [39946713584657, 39946700255761]
- Bulk pay group import not allowed after payroll processed, and it wipes payroll data. [39946720034449]
- No automatic labour-code structure update. [50939201839121]
- PAN/Aadhaar changes are not applied retroactively to filed returns. [39946840168209]
- Off-cycle payslips lack tax summary, loans, leave. [39946842907793]
- Not covered in this input: bank partner list, direct salary disbursal setup, bank file formats per bank, payout status tracking from the bank, salary advance/loan setup.

## 33. Gaps and not possible: loans, claims, F&F and reports

- Loan disbursal mode cannot be changed after any EMI is deducted [39946705615889]. Ongoing loans editable/cancellable only before repayments start in Keka [39946757543441]. Ongoing loan needs a loan policy assigned first.
- Loan perquisite rate is entered manually per category (SBI rate + year); no auto feed described [39946742065425].
- Perks: cannot delete while assigned; bulk import cannot update existing perks; cannot appear in pay register; proration change does not affect processed cycles; no assignment date in a processed month [39946757222289, 39946713478929, 39946721353361].
- FBP changes only at FY start, joining, or salary revision [39946660095761].
- Expense claims cannot be edited or cancelled once approved or paid; payment mode change only before approval [39946848733329, 39946617203729].
- Paid bonuses cannot be edited [39946615327505].
- F&F leave encashment days capped at leave balance; workaround needs LWD change and manual balance edit [50940596467473].
- Backdated exit after processed payroll not possible from profile; only via Exit Import [50941349030673].
- Half-yearly PT exit behaviour not configurable yet [44249456585617].
- Pay register: fixed columns cannot be removed; layout changes apply retroactively to all months [39946721353361].
- Compensation cost comparison cannot mix dimensions; max 3 items. Budget estimation can only pick existing departments, roles, experience values [39946698983185, 39946750081937].
- Payroll settings do not apply to imported past payroll data [39946821583249].
- Exit Settlement v2, off-cycle payroll, bank NOC, Transactions Report, pay schedule items are US payroll only; WPS and air ticket are GCC only.
- Contractor fixed compensation: multiple pay rates not supported; per annum type removed [44614003552785].
- Many articles in scope are empty stubs or "see article" pointers (about 75 video/FAQ items), so details for arrears, LOP reversal, rollback, payslip hold, bank statement, rounding, VPF, intern salary structure, TDS override, tax regime change were not available in this input.
- Stub articles (Admin Actions > Payroll video section): 39946865680529, 39946770812689, 39946921495057, 39946908100369, 39946872606481, 39946693328913, 39946882098193, 39946869767313, 39946723579537, 39946882857361, 39946921471505, 41500518495505, 41500664776849, 39946910853905, 39946886177937, 39946946057361, 39946869832977, 39946878351889, 39946871945233, 39946844323601, 39946786281617, 39946699534609, 39946899505809, 39946715509393 (topic list only), 39946922375441, 39946955004433, 39946890005009, 39946870042641, 39946889835665, 39946771278609, 39946875523729, 39946877817489, 39946882192657.
- Stub articles (FAQs > Payroll videos): 39946873573521, 39946896578833, 39946879146001, 39946878976017, 39946888315153, 39946868076561, 39946888678161, 39946905574289, 39946873316241, 39946868220817, 39946873377937, 39946888718737, 39946879430033, 39946868455697, 39946868487953, 39946873998865, 39946888751249, 39946902174865, 39946884609425, 39946905415569, 39946888759185, 39946879986449, 39946912854929, 41500480768273, 39946868360465, 39946868820753, 39946873425809, 39946888467345, 39946879786769, 39946868761361, 39946889095953, 39946897195921, 39946888941713, 39946874441745, 39946874073105, 39946888086033, 39946905492881, 39946905020049, 39946869013137, 39946880016145, 39946888791825, 39946868542481, 39946905536273, 39946880193937, 39946904670353, 39946888024081, 39946904468753, 39946868112273, 39946888208657, 39946869162001, 39946923929617, 39946869180433, 39946905845649, 39946904322577, 39946910876305, 41456820932113, 41463342712849, 41456842256401, 41456748435089, 39946897213969, 39946880072209, 39946905785105.

## 34. Gaps and not possible: statutory and income tax
- No direct API sync with EPFO or ESIC; ECR and ESIC files must be uploaded manually. TRACES upload of 24Q/26Q and Form 16 download are manual. [39946840106641] [39946687266193] [39946614310673]
- Keka does not file ITRs (redirects to partners). Form 16B cannot be generated. [39946656445713] [39946701836689]
- Form 16 Part A/B is not produced natively; must come from TRACES. [39946614310673]
- ESI is not auto-computed when eligibility is switched on mid-cycle; needs manual override. [39946862083729]
- PT logic cannot be changed for previous-employment PT or mid-cycle state transfers; override only. Half-yearly exit deduction behaviour not configurable yet. [50941663156369] [43889873965329]
- Sept 2026 PF ceiling pro-ration not automatic for joiners, revisions and exits. Revised PF not applied if PF settings unchanged. [51244868250385]
- TDS cannot be disabled on range-based salary structures. PF Excel override takes numbers only. Declarations cannot be locked while monthly window is open. [39946557736465] [39946546604433] [39946718427793]
- Gratuity last drawn salary beyond Basic + DA must be calculated manually; fixed-term 1-year gratuity automation was only "expected". [39946690725009] [41464340017937]
- Labour Code 50% wage rule: no automatic check described; admins review structures themselves. [41464340017937]
- Not covered in part C articles: UAN management, statutory bonus (Payment of Bonus Act), previous-employer income field detail, Form 16 release steps, Form 27Q generation.
- Stub or truncated articles: 39946716724881 (empty duplicate of 39946614700689); 39946612747793 (old vs new comparison table missing); 39946690725009 (ends at a heading); 39946871713553 (video stub); 39946568348561, 39946725885073, 47955353405329 (cut off mid-steps); 39946817571729 (only the PF on/off toggle).

## Things Keka does that a small/mid Indian company would care about
- Pay groups per legal entity with their own cycle, attendance cut-off, statutory settings and payslip template.
- Six-step monthly run that pulls leave, attendance, LOP, joiners, exits, F&F, bonuses, revisions, OT, shift allowance, claims, expenses, ad-hoc items, holds and arrears into one flow.
- Formula-based salary structures (JavaScript-style, nested IF) with range-based default bands, custom, daily wage, hourly and piece-based structures, plus a salary preview.
- Solver for gross when employer PF/ESI are inside CTC.
- Component switches: LOP-proof with threshold, include in arrears, pay outside salary with its own bank statement, hide on payslip, FBP, rounding.
- Backdated revisions create arrears automatically, including PF and ESIC arrears; bulk revision import with multiple future dates.
- Earned bonus accrual for Payment of Bonus Act style cycles.
- Two hold types (processing vs payout) and partial hold by % or days for notice period.
- LOP adjustment and LOP reversal up to 3 months back, with Excel imports.
- Maker-checker approval for locking payroll and for salary/bonus changes.
- Partial or full rollback with typed CONFIRM and clear recalculation rules.
- Off-cycle runs with their own payslips, payments and statutory views.
- Guided error fixes before lock and in imports.
- Payslip password as PAN in uppercase, release reminder banner, hold back released payslips, email payslips and F&F statements.
- Penny-drop bank verification at Rs 5 each.
- Payment batches and downloadable bank transfer statement.
- Zoho Books and Tally journal voucher integration.
- Mid-year start: skip months and import past payroll; previous employer income capture.
- Finance audit log and a large set of payroll reconciliation and cost reports.
- Pay-group level PF, ESI, LWF and PT settings, with employer share inside or outside CTC and option to hide employer share from payslip.
- Already updated for the EPF ceiling change to ₹25,000 (17 Sep 2026) including EDLI cap ₹125 and EPF admin charges, with Sept pro-ration (manual for joiners/exits).
- ECR with NCP days from LOP and DOJ/DOE, ESIC monthly return report, challan files; ABRY support; EDLI exemption switch.
- Automatic PF recalculation on arrear LOP and ESI including arrears.
- ESI contribution-cycle rules (Apr-Sep, Oct-Mar) enforced, with previous-income handling for mid-cycle joiners.
- State PT slabs with linked locations, Tamil Nadu by corporation/panchayat, revised West Bengal slabs from Oct 2026, PT at exit and resettlement.
- LWF by registered state with location mapping, and Kerala IT Act flat ₹100+₹100.
- Override screens for PF (incl. VPF), ESI, LWF, PT and TDS: per employee, month range, bulk Excel, and in the current payroll run.
- Old/new regime with default new, admin bulk update, and employee self-switch with cut-off.
- Declaration windows (monthly start/end, yearly cut-off, joiner rule), approvals, proof mandatory option, per-employee lock/unlock, reminders 7 days ahead.
- Employee declarations: 80C bucket, other deductions, allowances, HRA (month-on-month or annual, ₹1 lakh default option, landlord PAN rule), housing loan 24(b)/80EE/80EEA, other income; Form 12BB.
- Declared vs Approved computation views and a forced proof cut-off acknowledgement.
- Explanations of month-to-month TDS changes with reasons.
- Component taxability under both regimes (Rule 2BB(3)), 17(1)/17(3) earning section, outside-annual components in tax.
- Employer PF + NPS ₹7.5 lakh perquisite handling.
- Form 24Q with challan mapping, CSI validation, FVU, 27A, Annexure 1, mark as filed; Form 26Q for contractor TDS including payments outside Keka.
- Form 16 upload with PAN matching and desktop DSC signer that merges Part A + B.
- Gratuity in F&F with ₹20 lakh exemption cap and 5-day (190) / 6-day (240) work week setting.
- Links to third-party ITR filing (Cleartax, Quicko, Taxspanner).
- Employee loans with categories, policies, eligibility (probation / N days / salary range / notice period), multi-level approval with auto-approve timeouts, flat or reducing interest, EMI caps, and amount cap as % of salary or fixed (lower of).
- Interest-free / concessional loan perquisite tax using the SBI benchmark rate per category.
- Skip EMI (raise EMI or extend tenure), foreclosure by salary/bank/cheque, ongoing-loan migration, bulk loan import, disbursal outside payroll.
- Loan EMI split per category on payslip, with accounting mapping for Tally / Zoho Books.
- Perks with taxable/non-taxable, employer-borne tax under 192(1A), fixed/formula/individual values and proration.
- Reimbursable component claims with proofs, admin can change amount and payout month; unclaimed amounts paid as taxable special allowance; separate reimbursement payslip.
- Flexible Benefit Plan with restricted change windows.
- Components outside CTC included in TDS, Form 16 and 24Q.
- Bonus handling: partial pay, carry forward/void, pay outside payroll, choice of TDS timing.
- Maker-checker approval for salary revisions and bonuses by rule.
- F&F inside exit flow: leave encashment formula, gratuity (5/6-day week, fixed-term after 1 year), notice buyout formula, one-time payments and deductions, settlement month, downloadable F&F statement, post-exit resettlement with auto TDS, auto PT on exit.
- Expense claims and advances, mileage via odometer, manual km or GPS clock-in trips, 20 MB receipts.
- Ready reports: PF ECR (incl. arrear ECR), PF admin charges, monthly cost, CTC, salary revisions, YTD, proof submission, previous employment, payroll status, gratuity, F&F, loans; state/act compliance reports.
- Customisable pay register with per-component calculation drill-down and optional employer contribution columns.
- Custom Report Builder and pay analytics (compa-ratio, penetration ratio, budget estimation, location and cost comparisons).
- Employee self-service for payslips, tax computation (declared vs approved views), Form 12BB, ClearTax tie-in, and a mobile app with salary data protection toggle.
- Kerala IT/ITES LWF and EDLI exemption options.
