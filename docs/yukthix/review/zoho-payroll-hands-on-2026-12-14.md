# Zoho Payroll (India): hands-on settings notes (14 Dec 2026)

View only, in the founder's own trial organisation (3 demo employees, demo template). Nothing was saved, enabled or deleted. The employee list and pay data were not read. Settings, module front pages and the report list only.

## Organisation
- Branding; **work locations** (each with a filing address, employees counted per location); departments (with code); designations.
- **AI control centre: MCP server access**: lets outside AI clients connect to the payroll org, with chosen permitted operations.
- Roles: Admin, Manager (everything except org settings), **Reimbursements and POI Reviewer** (view and approve reimbursements and investment proofs), plus custom roles.
- Tax details: PAN, TAN, TDS circle / AO code, tax payment frequency, **tax deductor** (employee or non-employee, name, father's name; needed before Form 16).

## Pay schedule
- Monthly; working days Mon–Fri; pay day last day of the month (or a fixed date); first pay period; upcoming payroll list. **Cannot be edited after the first pay run.**

## Statutory components
- EPF, ESI (10+ employees, wage below 21,000), **professional tax per work location** (PT number, state, deduction cycle, state slabs), **labour welfare fund per state** (e.g. Telangana employee 2, employer 5, yearly; on/off), **statutory bonus** (Payment of Bonus Act, 8.33 %–20 %).

## Salary components
- Earnings: Basic (50 % of CTC), HRA (50 % of basic), conveyance, children education, transport, travelling, fixed allowance, overtime, gratuity, bonus, commission, leave encashment, notice pay, hold salary (non-taxable); each with fixed / variable, calculation, **consider for EPF (always / only if PF wage below 15,000 / no)**, consider for ESI, active / inactive.
- Deductions: withheld salary, notice pay deduction (one time).
- Benefits: voluntary PF (recurring).
- **Reimbursements as salary components** with a maximum amount: fuel, driver, vehicle maintenance, telephone, LTA; can be marked as **FBP (flexible benefit plan)** components.
- Salary templates (CTC break-up templates).

## Employee portal and declarations
- Portal on/off; **banner message with an end date**; portal contact email; show documents in the portal; web tabs.
- **Flexible benefit plan** declaration (needs an active FBP component).
- **Reimbursement claims**: last day of the month to submit bills; emails when the last day changes, when submission is released and when locked.
- **Income tax declaration**: locked until HR releases it; HR can declare on someone's behalf; allow switching tax regime; allow TDS change above the calculated tax; auto reminder.
- **Proof of investments**: locked until released; "employees yet to submit" list; **approved proof amounts used from a chosen month (default March)**; allow regime switch; allow TDS change during payroll; **attachments mandatory**; **reviewer comment mandatory for partial approval**.

## Email and PDF
- Email templates: payslip, payslip for employees without portal, **off-cycle and one-time payroll payslip**, **full and final settlement payslip**; sender address on an authenticated company domain.
- Payslip PDF templates: Elegant (default), Standard, Mini, Simple, Lite, Simple spreadsheet, Professional.
- Reporting tags on employees (mandatory or not, visibility conditions).

## Approvals and controls
- **Pay run approval**: simple (anyone with the permission), **multi-level (all levels must approve)**, custom criteria.
- **Salary revision approval**: simple, multi-level, custom.
- Per module (employees, contractors, pay runs, loans): custom fields (59), custom buttons and links, **validation rules**, **record locking** (which actions and fields stay allowed after a record is locked, and by whom), related lists.
- **Contractors module** (optional): contractors and their pay alongside employees, same roles and workflows.
- Workflow rules, actions (email, in-app, field update, webhook, function; daily limits), schedules, logs.

## Leave and attendance link
- Leave types, holidays per work location, attendance (shifts, hours, regularisation).
- **Attendance cycle** separate from the pay month; **payroll report day 1–7 days after the cycle ends and before pay day**; leave encashment in the pay run (formula component).
- Import opening leave balances (added to existing).

## Paying people
- **Zoho Payments payouts**: add funds, pay every employee's bank account from the app (fee 3 per employee per pay run plus GST).
- Direct deposit through **ICICI, HSBC, Axis (Neo for Corporates)**; bank-side approver; the link expires every 30 days and needs OTP to renew.
- Integrations: Zoho Books (journal sync), Zoho Expense (reimbursements), Zoho Analytics.

## Modules (front pages)
- Pay runs (regular, off-cycle, one-time; history), approvals, **Form 16** (verify deductor, upload Part A, generate, **digitally sign**, publish / email), **loans** (instalments from salary; loan perquisite), **Giving** (donation campaigns employees contribute to from salary), documents (organisation folder), "track TDS liabilities and generate Form 138".
- **Reports (41)**: payroll summary, monthly salary register, salary statement, pay summary, **payroll liability summary**, leave encashment, loss of pay, variable pay, scheduled earnings; EPF summary, **EPF ECR**, ESI summary and monthly, PT summary / employee-wise / annual, LWF summary; compensation details, reimbursement claims, **perquisites**, full and final, salary revisions and history, **salary withhold**; FBP, investment declaration, POI; benefits and deductions, **donations**; TDS summary, **Form 24Q**; loan outstanding, **loan perquisite summary and projection**; payroll journal; activity log; scheduled workflow reports. Favourites, shared and **scheduled reports**.

## Not opened
Organisation profile, users, subscription, bank accounts, data backup, EPF and ESI set-up forms (open only on Enable), PT slab pop-up, employees, pay run details, documents.

## Second pass (sub-pages)
- **Salary template inside**: Basic 50 % of CTC, HRA 50 % of basic, fixed allowance as the balancing figure, telephone reimbursement with a monthly maximum and **monthly carry forward** of the unused limit; monthly and annual columns; CTC total.
- **PT slabs pop-up (Telangana, monthly, effective date)**: up to 15,000 nil; 15,001–20,000: 150; above 20,000: 200. Slabs carry an effective-from date.
- Approvals module: **reimbursement claims** (filter by claim month and employee; HR can add a claim for someone), **proof of investments** ("3 employees yet to submit", filter by year, tax regime, employee), **salary revisions** (filter by payout month; **send revision letters** in bulk).
- Holidays: per year, **filter by work location**.
- Leave types page is a set-up wizard (5 steps, "mark as completed"); attendance preferences as noted above.
- Documents: organisation folders (none yet).

## Still not opened
- EPF, ESI and statutory bonus set-up forms: they open only by pressing **Enable**, and I did not press it (it can switch the setting on in someone else's account).
- Attendance management "Configure now" (a button, not a link; same reason).
- Pay run screens (need set-up finished first), employee records (personal data).

## Third pass: set-up forms (opened with the founder's OK, then Cancel; nothing saved)
- **EPF form**: EPF number; deduction cycle; employee rate **12 % of actual PF wage or restricted to 15,000**; employer rate the same choice, split shown as EPF 3.67 % + EPS 8.33 % (EPS on max 15,000); switches: include employer PF in the salary structure (CTC), **include employer EDLI in CTC**, **include admin charges in CTC**, **override the PF rate per employee**; with loss of pay: **pro-rate the restricted PF wage by days worked**, and **if PF wage falls below 15,000 after LOP, count all applicable components**; worked example for 20,000 PF wage (employee 2,400; employer EPS 1,250 + EPF 1,150); "preview EPF for several cases".
- **ESI form**: ESI number, deduction cycle, employee and employer % of gross, include employer ESI in CTC; note that a person whose pay rises above 21,000 keeps contributing till the end of the contribution period (Apr–Sep / Oct–Mar).
- **Statutory bonus form**: paid monthly or yearly; % between 8.33 and 20 of salary or minimum wage; monthly payment is taxable; % can change only from the next financial year once assigned; **minimum wage per state** (bonus on the higher of minimum wage or basic + DA).
- **Attendance preferences**: shift check-in / check-out (day boundary derived from the shift); working hours from first-in-last-out or every valid pair; minimum and maximum hours for half day and full day; **regularisation anytime or limited to N requests a month**.
- Leave types: list with type and status (only "Absent", inactive, in this trial).

## YukthiX code check

Read-only check on `test/yukthix-main`, 14 Dec 2026, with Grep. Nothing built or run. `api/` = `apps/api/src/`, `schema` = `apps/api/prisma/schema.prisma`, `settings` = `api/org-structure/settings-registry.ts`, `web/` = `apps/web/app/yx/(app)/`. "Decided" points to `compare-payroll.md` rows (A1-F12), `compare-expenses-pay.md` rows (B1-C10) or numbered answers in `compare-summary.md`. The figures another builder is fixing on `fix/yukthix-pay-figures-2026` (EDLI 25,000, mid-month split, ECR due date, loan exemption 2,00,000, NPS 10/14 %, HRA 8 metros) count as in progress, not gaps.

| # | Zoho feature | YukthiX | Evidence | Decided? |
|---|---|---|---|---|
| 1 | Work locations with a filing address, people counted per location | Partial | `schema:3034` Location with a state; PT/LWF state comes from the location (`api/payroll/runs.service.ts:1591-1594`); PT registration is per state, not per location (`api/payroll/setup.service.ts:181-184`) | - |
| 2 | Departments (with code), designations | Yes | `schema:3064` Department, `schema:3088` Designation | - |
| 3 | MCP server access for outside AI clients | No | no MCP code in `api/`; a key-based public API exists (`api/public-api/api-key-auth.guard.ts`) | 3250 (read-only People API + webhooks) |
| 4 | Roles: Admin, Manager, Reimbursements and POI Reviewer, custom roles | Yes | custom roles on permission profiles (`api/access/access.service.ts:130`); proof decisions need their own key (`api/payroll/tax.controller.ts:200`) | 2456 |
| 5 | Tax details: PAN, TAN, AO code, payment frequency, tax deductor | Partial | TAN required on the entity (`api/payroll/setup.service.ts:178`); responsible person per registration (`api/payroll/dto-5b.ts:40`); no AO code field (only PAO code in e-TDS, `api/statutory/etds.ts:154`) | D13 keep ours |
| 6 | Pay schedule: monthly, work days, pay day last day or fixed | Yes | pay day after period end (`api/payroll/pay-dates.ts:35`); day basis calendar / 30 / 26 (`api/payroll/calc.ts:63`); pay groups (`schema:9125`) | A4 keep ours |
| 7 | Pay day on a holiday moves to the previous working day | No | `payDateOf` adds days with no holiday check (`api/payroll/pay-dates.ts:35-38`) | A5 Take Z (not built yet) |
| 8 | Schedule cannot be edited after the first run | Yes (ours differs) | pay group versions from a date instead of a hard lock | A4 keep ours |
| 9 | EPF | Yes | IN.PF rule; EDLI figure in progress on the other branch | D1 |
| 10 | ESI (wage limit, contribution periods) | Yes | `api/payroll/calc.ts:287` | D3 |
| 11 | Professional tax per state, slabs filled in from the state | Partial | 23 PT jurisdictions in `api/statutory/packs/in.json` (KA, TN, MH, TS, DL, HR, UP, RJ, UK, HP, AR, JK, CH, AP, GJ, WB, OD, MP, AS, MZ, SK); none for Kerala, Bihar, Jharkhand, Meghalaya, Tripura, Manipur, Nagaland, Puducherry. See bug below | D4, batch H |
| 12 | Labour welfare fund per state, on/off | Partial | LWF in `api/payroll/calc.ts:312`; rule files for KA, TN, MH, TS, DL, AP, GJ, PB, CH, WB, OD only (no Haryana, Kerala, Goa, Madhya Pradesh, Chhattisgarh) | D5, batch H |
| 13 | Statutory bonus 8.33 %-20 % | Yes | `settings:824-825` min and max rate; `api/payroll/bonus.ts` | D6, C9 |
| 14 | Earnings list (basic, HRA, allowances, overtime, gratuity, bonus, commission, leave encashment, notice pay) | Yes | starter components `api/payroll/starter.ts`; F&F lines `api/payroll/fnf.service.ts:78`, `:310-318` | B1 |
| 15 | Component "consider for EPF: always / only below 15,000 / no" | Yes | `schema:9170` `pf_below_ceiling`; `api/payroll/calc.ts:222` | B2 (built) |
| 16 | Component "consider for ESI", active / inactive | Yes | `schema:9171` `esi_wage`, `schema:9186` status | B1 |
| 17 | Withheld salary, hold salary | Yes | holds and release `api/payroll/payroll-5c.controller.ts:251-263`; `schema:9664` PayrollWithhold | C8 |
| 18 | Notice pay deduction (one time) | Yes | `api/payroll/fnf.service.ts:310-318`; `settings` `payroll.notice_shortfall` | C11 |
| 19 | Voluntary PF | Yes | `api/payroll/calc.ts:277` | - |
| 20 | Reimbursements as salary components with a maximum, FBP, monthly carry forward of the unused limit | Yes | `api/payroll/flex.ts:31-33` (entitled = monthly x months + carried in - claimed); `api/payroll/dto-flex.ts:9`; `settings:812` year-end pay or carry; `web/payroll/flexible-benefits`, `web/me/flexible-benefits` | B8 / E5 built; FBP tax in new regime waits for CA item 56 (2480) |
| 21 | Salary templates (Basic 50 % of CTC, HRA 50 % of basic, balancing fixed allowance) | Yes | `schema:9198` SalaryTemplate; balancing line in `api/payroll/structure.ts` | B3, B4 |
| 22 | Employee portal on / off, invite | Yes (ours differs) | everyone uses `web/me` (payslips, tax, declarations, loans) | E10 keep ours |
| 23 | Portal banner message with an end date | No | only the platform maintenance banner (`api/platform/maintenance.service.ts:46`); company announcements exist in Engage | - |
| 24 | Portal contact email, show documents | Partial | payslip queries (PAY-20) and `web/me/pay-documents`; no pay contact email setting | - |
| 25 | FBP declaration | Yes | `web/me/flexible-benefits` | B8 / E5 |
| 26 | Reimbursement claim cut-off, three emails | Partial | `settings:298` `expense.payroll_cutoff_day`; no emails when the day changes | E6 keep ours |
| 27 | IT declaration locked until HR releases it | Yes | windows `api/payroll/tax.controller.ts:153-159`; refused when closed `api/payroll/tax.service.ts:766` | E1 (built) |
| 28 | HR declares on someone's behalf | Yes | `api/payroll/tax.controller.ts:140-146` | E2 (built) |
| 29 | Allow switching tax regime | Yes | `api/payroll/tax.controller.ts:98` regime request; `settings:804` cut-off | D9, B6 |
| 30 | Allow the employee to ask for more TDS than calculated | No | only HR's manual TDS cap (`api/payroll/tax.service.ts:984`) | - |
| 31 | Automatic declaration reminder | Yes | `settings:390-391` Home reminders 7 days before | - |
| 32 | POI "n employees yet to submit" list and nudge | No | HR list shows sent proofs only (`packages/yx-ui/src/screens/pay/admin-tax-loans.tsx:748`) | E3 keep ours (nudge not covered) |
| 33 | Approved proof amounts used from a chosen month | Yes | `settings:806` `tax.proof_cutoff`; `api/payroll/tax.service.ts:136` | E4 |
| 34 | Attachments mandatory for proofs | Yes | proof files per line (`api/payroll/tax.service.ts:850-862`) | E4 |
| 35 | Reviewer comment mandatory for part approval | Yes | `api/payroll/tax.service.ts:927-931` | E3 |
| 36 | Payslip emails incl. off-cycle, one-time and F&F | Yes | `api/payroll/payslips.service.ts:120-137`; off-cycle and F&F run titles `api/payroll/runs.service.ts:1383`; password PDFs `settings:807` | C5, C10, F6 |
| 37 | Sender address on an authenticated company domain | Yes | DKIM on the company's verified domain `api/email/email.service.ts:24-30` | - |
| 38 | Seven payslip PDF designs | Partial | one layout editor per company with Indian languages (`schema:9385` PayslipLayout) | F7 keep ours |
| 39 | Reporting tags on employees | Partial | custom fields on employees (`api/custom-fields/custom-fields.service.ts:63`) | - |
| 40 | Pay run approval: simple / multi-level / custom | Partial | fixed in code: two steps if 2+ others can approve, else one (`api/payroll/runs.service.ts:1366-1378`) | F1 Mix; 2644 (payroll keeps a locked maker-checker step) |
| 41 | Salary revision approval type | Partial | one step by holders of pay rights (`api/employee-history`) | F2 Mix |
| 42 | Per module: custom fields, buttons, validation rules, record locking | Partial | validation rules `api/rules-admin/rules-admin.controller.ts:65`; no record locking on pay runs or loans (approved runs lock; reopen is PAY-49) | - |
| 43 | Contractors module | Yes | `api/payroll/consultants.service.ts:51` (194C / 194J, Form 140 / 26Q) | F10 |
| 44 | Workflow rules with email, field update, webhook, function | Partial | `api/rules-engine/automation.service.ts`; `schema:197` WebhookDelivery | 3250 (webhooks) |
| 45 | Holidays per work location (filter by location) | Yes | `schema:6296` HolidayCalendar.location_id | - |
| 46 | Attendance cycle separate from the pay month | No | attendance periods are calendar months (`api/time/periods.service.ts:21`) | 3262 (start day per entity, default 1st) |
| 47 | Payroll report day 1-7 days after the cycle | Partial | pay group cut-off day and release day (`api/payroll/pay-dates.ts:21-25`) | 2657 / E5 |
| 48 | Leave encashment in the pay run | Yes | `settings:798` `payroll.leave_encashment_basis`; `api/payroll/calc.ts:343` | C11 |
| 49 | Import opening leave balances (added to existing) | Partial | leave ledger keeps opening entries (`api/time/leave.service.ts:544`); no bulk leave balance import found; payroll opening balances import exists (`api/payroll/imports.service.ts:57`) | - |
| 50 | Leave types set-up wizard | Partial | leave screens exist; no step wizard (leave area, not payroll) | leave review 3251-3260 |
| 51 | Payouts from the app (pay every bank account) | No | bank files and uploaded results only (`api/payroll/payout.service.ts`) | 3242 (partner after launch) |
| 52 | Direct deposit through ICICI, HSBC, Axis | No | as row 51 | F8 Mix, 3242 |
| 53 | Books, Expense, Analytics links | Yes | journal as CSV, Tally, Zoho Books, SAP, Oracle (`api/payroll/ledger.service.ts:281`); expenses in the same product | F9, matrix rows 52-54 |
| 54 | Off-cycle and one-time pay runs | Yes | `api/payroll/dto-5c.ts:20` off-cycle kinds | C10 |
| 55 | Form 16: Part A upload, generate, digitally sign, publish | Partial | `api/payroll/tax.controller.ts:292-307`; signed PDFs checked (`api/payroll/documents.service.ts:16`); no signing in the app yet | D11; 3272 (USB DSC helper before Apr 2027) |
| 56 | Loans with instalments, loan perquisite | Yes | `api/payroll/payroll-5c.controller.ts:271-283`; perquisite `api/payroll/calc.ts:354-358`; exemption figure in progress | D14, E7, 2451-2454 |
| 57 | Giving (donations from salary) | No | - | F11 Skip |
| 58 | Organisation documents folder | Yes | documents module `api/documents`; pay documents `schema:7541` | - |
| 59 | Track TDS liabilities, Form 138 | Yes | `api/payroll/statutory-filings.service.ts:31` (24Q / 138) | D11, D12 |
| 60 | Payroll summary, salary register, salary statement | Yes | `api/payroll/reports.service.ts:33` (register, recon, variance, CTC, arrears, YTD, bank, holds, gratuity, loans) | F5 |
| 61 | Payroll liability summary (what the company owes per month) | Partial | statutory dues on Home (`api/payroll/statutory.controller.ts:84`); no one report with net pay + PF + ESI + PT + LWF + TDS owed and paid | F5 |
| 62 | Leave encashment, loss of pay, variable pay, scheduled earnings reports | Partial | inside the register; no separate reports | F5 |
| 63 | EPF ECR, ESI, PT, LWF reports and files | Yes | `api/statutory/filing-files.ts:9` (ECR 2.0) | D12, C2 |
| 64 | Perquisites report | Partial | perquisite list `api/payroll/tax.controller.ts:267`; no export | D15 |
| 65 | Full and final, salary revisions and history | Yes | `web/payroll/fnf`; PAY-12 history | C11, B5 |
| 66 | Salary withhold report | Yes | `holds` report `api/payroll/reports.service.ts:33` | C8 |
| 67 | FBP, investment declaration, POI reports | Partial | screens list them; no report export | F5 |
| 68 | Donations report | No | - | F11 Skip |
| 69 | TDS summary, Form 24Q | Yes | `api/payroll/statutory-filings.service.ts:31` | D12 |
| 70 | Loan outstanding; loan perquisite summary and projection | Partial | `loans` report yes; perquisite worked out per run, no summary or projection report | D14 |
| 71 | Payroll journal | Yes | `api/payroll/ledger.service.ts:281` | F9 |
| 72 | Activity log | Yes | PAY-46 audit with masked values (`api/payroll/audit.service.ts`) | F4 |
| 73 | Favourite, shared and scheduled reports | Yes | `api/library/report-catalogue.ts:28` payroll reports; `schema:16859` ReportSchedule | 2690 |
| 74 | PT slabs with an effective-from date | Yes | every rule set has valid from / to (`api/statutory/load-rule-file.ts:27`) | D16 |
| 75 | HR adds a reimbursement claim for someone | No | no "for someone" create in `api/expenses/claims.service.ts` | - |
| 76 | POI approvals filtered by year, regime, employee | Partial | proof list by workspace (`api/payroll/tax.controller.ts:180`); filters not checked | E3 |
| 77 | Send revision letters in bulk | Partial | bulk letter issue (`api/documents/letters/dto.ts:233`, PPL-28); increment letters one at a time from an approved revision (`api/documents/letters/fields.ts:57`) | B6 |

| 78 | EPF: 12 % of actual PF wage or restricted to the ceiling | Yes | `api/statutory/evaluator.ts:70-80`; per-person choice `api/payroll/calc.ts:68` (`pfOnActualWage`); dated ceiling 15,000 then 25,000 from 17 Sep 2026 (`api/statutory/packs/in.json:94-101`) | D1, B2 note |
| 79 | Employer share: its own actual / restricted choice | Partial | one per-person choice drives both shares (`api/statutory/evaluator.ts:73-76`) | - |
| 80 | Employer split EPF 3.67 % + EPS 8.33 % (EPS on the ceiling only) | Yes | `api/statutory/evaluator.ts:77-80` (EPS capped at the ceiling, EPF = 12 % less EPS, no EPS from age 58); Zoho's 20,000 example (2,400 / 1,250 / 1,150) comes out the same at the 15,000 ceiling | D1 |
| 81 | Employer PF, EDLI and admin charges in CTC (switches) | Yes | `api/payroll/structure.ts:88-94` (PF and ESI by template option; EDLI and admin by the component's in-CTC flag) | B3 |
| 82 | Override the PF rate per employee | Partial | per-person actual-wage choice and VPF (`api/payroll/calc.ts:68`, `:277`); no reduced 10 % rate, rates fixed in `api/statutory/packs/in.json:16-17` | - |
| 83 | With LOP: pro-rate the restricted PF wage by days worked | Partial | ceiling scaled only for part-month segments (joiners, mid-month changes) `api/payroll/calc.ts:257-259`; not for LOP days | - |
| 84 | With LOP: if PF wage falls below the ceiling, count all applicable components | Yes | `api/payroll/calc.ts:260-263` (earned after LOP) | B2 (built) |
| 85 | Preview EPF for several cases (with an LOP tick) | Partial | template test employee has `lop_days` fixed at 0 (`api/payroll/structure.ts:211`) | D2 Mix (not built yet) |
| 86 | ESI form: rates, employer ESI in CTC, covered to the end of the contribution period | Yes | `api/statutory/evaluator.ts:98-112` (rounded up, low-wage exemption, period cover); `api/payroll/structure.ts:62`; `api/payroll/calc.ts:284-289` | D3 |
| 87 | Statutory bonus paid monthly or yearly; monthly is taxable | Yes | `api/payroll/calc.ts:329-330` (monthly earning or yearly provision). See bug 2 | D6, C9 |
| 88 | Bonus % fixed for the year once assigned (changes from the next year) | No | rate comes from the `bonus.rate` option at run time (`api/payroll/runs.service.ts:1088`); no year lock found | - |
| 89 | Bonus on the higher of minimum wage or 7,000, minimum wage per state | Partial | maths right (`api/statutory/evaluator.ts:259-266`); minimum wage tables only for Karnataka and Tamil Nadu (`api/statutory/packs/in-min-wages.json`) | D6, batch H (bonus minimum wage per state) |
| 90 | Attendance: regularisation anytime or N a month | Yes | `settings:692` `attendance.regularise_monthly_limit` | 3268 |

Counts: 90 rows. Yes 50, Partial 28, No 12. EPF, ESI and bonus maths were read line by line; they match the law and Zoho's worked example, apart from bug 2 below.

### Worth adding (new, not already decided)
1. **Missing-PT-rule warning (fix first):** when someone works in a state with no PT rule file, the run must stop with "no PT rule for <state>" instead of deducting nothing. Default on, not a setting. Statutory correctness.
2. **PT and LWF for the remaining states:** Kerala (half-yearly, by local body), Bihar, Jharkhand, Meghalaya, Tripura, Manipur, Nagaland, Puducherry for PT; Haryana, Kerala, Goa, Madhya Pradesh, Chhattisgarh for LWF. This is D4 / D5 already, listed here only so the state list is not lost. CA to confirm each slab.
3. **Pay day on a holiday:** already A5; build it with an HR setting per pay group: previous working day (default), next working day, or no change.
4. **Employee asks for extra TDS:** an employee may ask for a fixed extra TDS each month (never less than calculated). HR setting per company, off by default. CA to confirm how it shows in 24Q / Form 16.
5. **POI "yet to submit" list:** on the proofs page, the people who declared but sent no proof, with a one-click reminder (once a day per person). Default on once the proof window opens.
6. **Payroll liability summary report:** one page per month and entity: net pay, PF, ESI, PT, LWF, TDS owed, paid and due date, from data we already have. No setting needed.
7. **Loan perquisite summary and projection report:** per loan the perquisite so far and to March, from the existing calculation. No setting needed.
8. **HR adds a reimbursement claim for someone:** for staff without a login, with the reason recorded and the person told. HR setting, off by default.
9. **Bulk revision letters:** issue increment letters for all approved revisions of a payout month in one go, reusing PPL-28 bulk issue (typed count confirmation). No setting needed.
10. **Pay notice banner on My pay:** HR posts a short notice with an end date on the employee pay pages (for example "proof window closes 15 Feb"). Off by default.
11. **AO code on the legal entity:** add the TDS assessing officer code next to TAN, optional, shown on Form 16. CA to confirm whether any return needs it.

12. **Employer PF basis of its own:** let the employer share stay on the ceiling while the employee pays on actual wage (and the reverse). HR setting per person, default "same as employee". CA to confirm.
13. **Reduced 10 % PF rate:** per legal entity, for establishments the PF law allows a 10 % rate. Off by default, dated. CA to confirm who qualifies.
14. **Pro-rate the PF ceiling by LOP days:** HR setting per legal entity, off by default (today's behaviour). CA to confirm it is allowed.
15. **Bonus rate fixed for the bonus year:** a new rate applies from the next bonus year start (`payroll.bonus.year_start_month`); a change mid-year is refused or dated forward. Statutory correctness; no setting.

### Skip
- **MCP server for outside AI clients:** pay data leaving through AI tools is a big privacy risk; 3250 already gives a read-only People API, and Ask YukthiX covers in-app AI.
- **Giving / donations from salary and its report:** already F11 Skip; rare, adds 80G receipt work.
- **Zoho Payments payouts and bank APIs:** already decided (3242, partner after launch); not new.
- **Seven payslip designs:** one layout editor with Indian languages already covers it (F7).
- **Custom buttons and record locking per module:** approved runs are locked and reopen needs two approvals (PAY-49); more locking rules add set-up with little gain.
- **Contractors as a separate switch-on module:** we already have consultants with TDS (F10).
- **Portal on / off and invite:** every employee already has `/yx/me` (E10).
- **Leave set-up wizard and opening leave balance import:** leave area, not payroll; take up in the leave review if wanted.
- **Separate reports for FBP, declarations, encashment, variable pay:** the screens and register already show them; add only if a customer asks.

### Real bugs seen
- **Bug 1: PT silently zero in states with no rule file.** `api/payroll/calc.ts:293` looks up `IN.PT` for the person's state; with no rule file it returns nothing and no PT line is made. The run check only warns for states whose rule charges PT (`api/payroll/runs.service.ts:1598`, `ptCharged` in `api/statutory/evaluator.ts:56`), and set-up asks the entity to register PT in that state (`api/payroll/setup.service.ts:182-184`) but never says the rule is missing. So a Kerala, Bihar or Jharkhand employee gets no PT deducted with no warning. LWF has the same gap for its missing states. Not checked by running code.
- **Bug 2: monthly bonus eligibility uses the month's earned wage, not the salary rate.** `api/payroll/calc.ts:328` passes the earned bonus wage (after LOP) to `bonus()`, which tests it against 21,000 (`api/statutory/evaluator.ts:264`). The yearly bonus uses the salary rate instead (`api/payroll/bonus.service.ts:354`, setting `payroll.bonus.eligibility_rate_on`; founder rule of 30 Oct 2026). So someone on a 22,000 rate with a few LOP days gets a monthly bonus (or provision) they are not due, and the two paths disagree. Not checked by running code.

## Fourth pass: employee record (founder's own demo employees, OK'd by the founder)
- Tabs: overview, salary details, investments, reimbursements, payslips and forms, loans.
- Overview: basic info, work location, portal access on/off, **PT on/off per employee**, personal info (DOB, father's name, PAN, differently-abled type), payment mode (cash / bank).
- Add-employee wizard: basic, salary, personal, payment; flag "**director / person with substantial interest**" (changes perquisite and tax treatment).
- Salary details: annual and monthly CTC, template, components; **perquisites sheet** with the Form 12BA list (accommodation, vehicle, driver, domestic help, utilities, concessional loans, holiday, travel, meals, education, gifts, credit card, club, use and transfer of assets, start-up ESOPs, non-qualified options, employer contribution to funds above the limit and interest on it, others): value as per rules, amount recovered, taxable amount. The wording cites the new Income-tax Act 2025 sections.
- Reimbursements: year-to-date per component: eligible, paid, approved unpaid, pending, **unclaimed** (unclaimed becomes fully taxable per a company setting "unclaimed reimbursement handling"; **LTA unclaimed can carry forward to the end of the 4-year block**).
- Investments: IT declaration and proofs per year; HR can submit on the employee's behalf.
- Payslips and TDS sheets per year; Form 16 per employee.

## Fifth pass: a demo pay run (15 Dec 2026, founder's own demo org, founder OK'd; run made, approved, rejected, recalled and deleted)
- **Before the first run** Zoho blocks pay runs until the 8-step setup is done: company PAN (entered by the founder), statutory components (can be "marked as completed" with EPF/ESI off), and **Zoho Books link** (bank account to pay from, payments recorded one by one or grouped, journal on accrual or cash basis, journal posted as **draft or published**, account mapping per pay component). Linked with draft journals at the founder's choice.
- **Draft run (preview)**: banner "**overdue by N days: salaries must be credited by the 7th**"; **pending tasks** ("3 employees' PAN not found"); period and base days, payroll cost, total net pay, pay day, taxes / benefits / donations totals. Tabs: employee summary (paid days, gross, deductions, taxes, benefits, reimbursements, net), taxes and deductions (employer vs employee, per PT state), **overall insights** (active / paid / skipped / new joiners skipped / withheld / released / LOP reversed counts, statutory summary, payment-mode summary, component-wise totals). Import / export of inputs.
- **Per person in a draft**: open the pay detail and **add LOP days or an earning inline**; menu: TDS sheet, **withhold salary**, **skip from this payroll**, revise salary, start exit, view employee.
- **Approve dialog**: after approval employees cannot claim reimbursements or change tax declarations for the month; tick **"post journal entries"** (unticked here, nothing posted).
- **Approved run**: status Payment due; per person payslip, TDS sheet, payment mode, payment status; **Record payment** (date, paid-through account, count per mode, send payslip emails; payslips show in the portal once payment is recorded): opened and cancelled. Menu: **reject approval (reason required)** → rejected; **edit pay run** → back to draft (pulls latest employee changes); draft menu: **delete pay run**.

## Code check (15 Dec 2026)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Missing-PAN warning on the run | Yes | payroll/runs.service.ts:483 (pan_missing, warn) |
| Withhold salary / skip from run | Yes | payroll/inputs.service.ts holds, runs.service.ts exclude |
| Reopen / void a run with reason | Yes | runs.service.ts 'reopened', payroll-5c.controller.ts void |
| Accounting journal export | Yes | payroll/exchange-files.service.ts, costing |
| Payslip release after payment | Yes | payroll/payout.service.ts, pay-dates.ts |
| **Wage payment deadline warning on a regular run** | **No** | wagesDueBy exists only for exits (lifecycle/exit-rules.ts:105) |
