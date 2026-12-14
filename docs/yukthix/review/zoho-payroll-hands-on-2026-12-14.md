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
