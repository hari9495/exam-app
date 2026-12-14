# RazorpayX Payroll: deep competitor notes (payroll)

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms or downloads were used.
The product is also called "XPayroll" (its old name) and "Payroll" in its own docs.

## Method and sources
- **Product docs.** razorpay.com/docs/payroll. The docs sitemap (`https://razorpay.com/docs/sitemap.xml`) lists **80 payroll pages**. All 80 were read, plus the `part-time-employees` page, which the sitemap does not list.
  - Each bullet group cites its page. A bare path such as `run-payroll` means `https://razorpay.com/docs/payroll/run-payroll/`.
  - Most pages say "Last modified" between Oct and Dec 2026. Some text inside them is older and contradicts other pages. These clashes are flagged **[stale]**.
- **Help centre (Intercom).** intercom.help/XPayroll has **142 articles in 11 collections**. All 142 were read. Most date from 2021 to 2023, so the docs win wherever the two disagree.
  - A bare number such as `5203217` is a help article id. Open it at `https://intercom.help/XPayroll/en/articles/<id>`.
- **[marketing]** marks razorpay.com/payroll product pages (`/payroll/`, `/payroll/pricing/`, `/payroll/payroll-compliance/`, `/x/payroll-enterprise/`). These are vendor claims that I did not verify.
- **[review]** marks review-site material. G2 and Capterra have no RazorpayX Payroll page; their Razorpay pages cover other products. Review points come from SoftwareSuggest (9 reviews, 4.3/5, mostly 2021 to 2023) and search snippets. The sample is small and old.
- **Blog.** One Razorpay payroll blog post was read (EPFO wage ceiling, Oct 2026) because it describes a real product setting.
- **Not accessible:** the product itself (it needs a login), the Payroll API reference (only linked, not read), webinars and videos, and the price of add-ons.
- Navigation paths are written as the docs give them (ADMIN OPTIONS → ...).
- Docs use two engine names. **Payroll 1.0** is the older engine. **Payroll 2.0** is needed for overtime auto-calculation, bulk one-time payments and bulk TDS override. Support must switch a company to 2.0.

## Quick map (admin left menu)
- **Home:** reminders, quick links (Generate/edit letters, Employee Custom Fields), the balance panel with **UPDATE BALANCE**.
- **People:** add one or many people, Invite many, employee profile. The profile has these sections: Basic Information; Compensation & Perquisites (Revise Compensation, Create Bonus, Manage Bonus); Pay (CTC Components, Recurring Deductions, Perquisites, Flexi Components); Provident Fund, Professional Tax, ESI, LWF & NPS; Past Payroll in FY; Payment Information; User Roles & Permissions; Stop Salary; DISMISS EMPLOYEE. **Pay Part-Time Employees** also sits here.
- **Pay Employees:** Run Payroll, One-time payments, Reimbursements, Advance Salary, Loans.
- **Bulk Actions:** One-Time Payment, TDS Override (both Payroll 2.0 only).
- **Approvals:** Pending Approvals, Initiated by Me, Completed. Bank-account validation requests also land here.
- **Reports:**
  - Salary Register, Missing Information and Ledger (all money movement, with statuses and invoices);
  - TDS (challans, View TDS Filings); Provident Fund, ESI & Professional Tax (challans);
  - Tax Deductions (proof status); Reimbursements; Documents; Resignations; Full and final settlement;
  - Attendance (Leave Report, Payroll Adjustments); Bonus Report; Loan Summary; ESIC Registration Report.
- **Integrations:** Jibble, UbiAttendance, CAMS biometric, Zaggle, Slack, WhatsApp, Plum, Pazcare, QuickBooks, the RazorpayX Current Account, and HRMS connectors.
- **Documents:** Common Organisation Documents.
- **Company Details:** Name & Address (logo), Provident Fund / ESIC / Professional Tax / LWF status, External Credentials (EPFO, ESIC, PT, Income Tax portal logins).
- **Settings:**
  - Payroll Setup; Default Salary Structure; Salary Structures; Component Library (with the Flexi component library);
  - Payments & Compliance Setup (PF, ESI and LWF settings, compliance-payment checkboxes, payout mode);
  - TDS Filing Setup / Tax Filing (auto 24Q, auto 26Q); Tax Deductions Setup (declaration and proof windows);
  - Holidays, Leaves and Attendance; Time & Attendance → Pay Rules (overtime);
  - Reimbursements Setup; Bonus Types; Employee Resignation Setup;
  - User Roles & Workflows; API Access; Two Factor Authentication; Integrations; Collaborators; Audit Report.

---

## 1. Account setup, KYC and money flow

### Sign-up KYC
- Two steps: verify the company bank account, then upload documents for the authorised signatory and the company. Files must be under 5 MB, not password-protected, in PDF/JPG/PNG. The PAN and the signatory's address proof must belong to the same person. Verification takes **1-2 working days**.
- Existing Razorpay payment-gateway merchants get the KYC fields pre-filled and verified.
- Document lists are given per entity type: LLP/Pvt/Public company, partnership, NGO/trust, sole proprietor.
- Src: `kyc`

### Setup checklist (account page)
- In order:
  1. Add employees (one, many, or invite by email). People finish their own profile from a welcome email.
  2. Enable compliances (Company Details → PF / ESIC / PT / LWF → EDIT).
  3. Store portal logins under **External Credentials** if Razorpay is to pay and file.
  4. Upload a logo: PNG, 5:1 ratio, transparent background. It shows on the dashboard and payslips.
  5. Set the default salary structure.
  6. Run the **Missing Information** report and "SEND EMAILS" to chase people.
  7. Check the Salary Register.
  8. Ask employees to declare tax.
  9. Add the Payroll account as a bank beneficiary.
  10. Add UANs.
  11. Enable resignations.
- Banner (Oct 2026): **automated PT payment for Karnataka is still paused** (see 6.4).
- Src: `account`, `quickstart`

### Two ways to hold money
- **Payroll Wallet (default):**
  - The company wires money into a Razorpay-held account (now at Axis Bank; an old Yes Bank account is auto-refunded). The balance updates within **24 hours**.
  - Only net-banking transfers work: no cheque or UPI. IMPS is recommended because it runs every day.
  - The source account must be whitelisted through **Source Account Validation** (May 2024).
  - There is no minimum or maximum top-up.
  - Rule: load funds at least 24 hours before execution.
- **RazorpayX-powered Current Account (linked):**
  - Partner banks: RBL, Yes Bank, IDFC First, Axis. Opening is digital, with doorstep verification by a relationship manager.
  - Once linked, the wallet stops working and every payout goes from the current account. The company name shows in the bank narration, and no manual loading is needed.
  - Penny-drop bank validation, vendor payments and auto-26Q become available.
  - No extra charge. No other bank's current account can be linked.
  - To link: share the Razorpay MID. There must be no pending ledger items and a zero wallet balance; move any balance out as a "contractor" payment marked Reimbursement / No TDS.
  - Unlinking goes through support, and only with no pending items.
- Src: `payroll-payouts`, `razorpayx-powered-current-account`, `integrations/current-account`; 5479925, 5479939

### Account hibernation
- An account that does not finalise or execute payroll for a long time is deactivated. Reactivating it needs support and a reason.
- Core payroll is mandatory: you cannot use only leave, bonus or other side modules.
- Src: `faqs`

---

## 2. Salary structure and components

### Default salary structure
- Path: Settings → Default Salary Structure → Edit Structure.
- Suggested split: Basic 50% of CTC, HRA 25% of Basic, LTA 15% of Basic, Special Allowance as the remainder.
- Each component has: % of CTC or a fixed amount; Percentage or Fixed; Taxable? (Yes / No / Partially). Extra components come from the Component Library.
- **Rule:** editing the default structure affects **only employees added afterwards**. Existing employees keep their structure.
- An old help article (2022) "highly recommends" not using custom structures, and says Razorpay's default is already tax-optimised.
- Src: `account`; 5160686

### Multiple salary structures (Apr 2026)
- Path: Settings → Salary Structures → Manage → Add Structure → **Create new** or **Create from existing structure**.
- Name (must be unique), description, % or amount per component, and a **residual component** that balances to 100% of CTC.
- **Preview with a sample CTC** (for example ₹12,00,000) before saving.
- You can disable a structure, but **not while any employee is assigned** to it. Disabled structures stay for history.
- Assign a structure: People → Employee Management → Edit Salary Details → pick a structure, then override amounts if needed.
- **Rule:** "Changes to active structures don't affect existing employee assignments". This contradicts `compensation/special-allowance`, which says editing a shared structure "corrects every employee on that structure at once". **[stale/conflict]**
- Src: `multiple-salary-structure`, `changelog`

### Salary Component Library (Mar 2025; expanded Feb 2026)
- Path: Settings → Salary Component Library. Four types: **Earnings (32 predefined)**, **Deduction (18 predefined)**, Non-Payable Benefits, Perquisites.
- **Earnings set-up has three steps:**
  1. General: name (unique), display name, description, pay frequency (Monthly / Quarterly / Annually / Ad hoc).
  2. Taxation: exempt in the old and/or new regime, with the exemption section. Choose **Prorated TDS** (spread over the remaining months of the FY) or **Instant TDS**. Tick which wages it counts in: **PF wage** (only when Basic < ₹15k), **ESI wage**, **PT wage**, **LWF wage**.
  3. Review.
- **Deduction set-up:** Recurring or Ad-hoc; prorate on/off; calculate arrears on/off; tax-exempt in the old or new regime. Deductions can be **gross-pay (pre-tax) or net-pay (post-tax)**.
- **Locked fields:** only the **amount** can be changed during a pay run; the name and taxability are fixed by the library.
- You cannot disable a component that is used in an un-executed payroll or an active employee's structure.
- Edits apply only to future runs.
- Exemption sections offered include 10(2), 10(10A), 10(10C), 10(14) and agricultural income.
- Claim: the system "alerts admins to regulatory changes and blocks payroll processing until compliance is ensured" (for example, a PF wage-ceiling change).
- Src: `component-library`

### Per-employee compensation pages (Apr 2026)
- People → employee → Pay has four tabs:
  - **CTC Components:** fixed, variable and other. Add a component from the library with a monthly amount and an **effective date**.
  - **Recurring Deductions:** type, monthly amount, start and end date, bulk upload. Examples: cab, hostel, medical insurance, loan EMI.
  - **Perquisites:** rent-free accommodation, interest-free loan, stock options, car rental. Enter the value and the employee's own contribution; the net value is taxed.
  - **Flexi Components:** see 9.
- There is also a pie-chart summary of fixed, variable and other pay.
- Changes take effect from the next payroll cycle. History is kept.
- Src: `compensation`, `compensation/ctc-components`, `compensation/recurring-deductions`, `compensation/perquisites`

### Special Allowance as the balancing figure, and the minimum-wage stance
- Special Allowance = CTC − (Basic + HRA + other fixed + employer PF + employer ESI). Employer PF and ESI sit **inside CTC** and do not show as earnings.
- **Payroll 2.0** flags a negative Special Allowance and **skips the employee at finalisation**. The fix is to lower the Basic/HRA percentages.
- The old engine silently cut Basic or HRA. The docs now call that a minimum-wage risk: Payroll 2.0 "never" changes Basic or HRA automatically.
- Src: `compensation/special-allowance`; `faqs` (Special Allowance)

### Minimum wage
- There is **no state minimum-wage table or check** in any doc. The only mention is a "Watch Out!" telling admins to check minimum wage when setting Basic (`salary`), plus the Payroll 2.0 rule above.
- Gap: a customer has to check minimum wages outside the product.

### Labour codes (wage definition)
- No doc mentions the Nov 2025 labour codes or the 50% wage rule.
- PF still uses the 2019 "all allowances except HRA" basis, with an option to use only Basic (see 6.1).
- Not found.

---

## 3. Running payroll

### Monthly flow
- Path: ADMIN OPTIONS → Pay Employees → Run Payroll.
  1. Edit each row: **Additions**, **Deductions** (recovery amount or LOP days), **Arrears**, **Overtime**.
  2. Click **FINALIZE PAYROLL**.
  3. To go back, click MAKE CHANGES.
  4. Click **REQUEST EXECUTION**.
  5. Enter the **OTP** (email or authenticator app).
- **Rules:**
  - Only **one month can be finalised at a time** (since Sep 2021), because TDS uses only executed months.
  - **Nothing can change after execution**, and salary payments **cannot be reversed**. Fix mistakes as arrears or deductions next month.
  - **March payroll cannot run out of order** for active employees, and neither can a leaver's last month. Other months can (for example, February before January).
  - **April is blocked** if last March's payroll or any leaver's F&F payroll is missing.
- Src: `run-payroll`, `exceptional-cases`, `tds/form-24Q`, `faqs`

### Execution deadlines (Razorpay's internal cut-offs)
| Compliance | Execute payroll by | Government due date (per Razorpay) |
|---|---|---|
| TDS (salary and contractors) | 5th | 7th |
| PF | 10th | 15th |
| ESIC | 10th | 15th |
- The statutory-compliance page lists ESI as due on the **7th**. That conflicts with the table above, and the legal date is the 15th. **[conflict]**
- Src: `execute-payroll`, `statutory-compliance`

### Pre-run checks
- The **Missing Information** report (bank, UAN, PAN and so on).
- The Salary Register check against CTC.
- **Finalisation Error Report** (all months): negative net pay; future payroll already executed; previous FY's March not executed; March or F&F not executed. With auto-payroll on, a failure emails the admin a link to the report.
- **Skipped Summary Report** (March).
- **PF mismatch rule:** employee and employer PF must match **to the rupee** (excluding admin and EDLI charges). Even a ₹1 gap skips the employee.
- The suggested fix for negative net pay is to "add a reimbursement" to balance it, then recover it next month.
- Src: `tds/form-24Q`, `provident-fund`

### Skip, stop, hold, one-person run
- **Skip** one month for one person (SKIP THIS) or in bulk with department and location filters (SKIP SELECTED, Skip All Except Selected). Undo with **Resume Pay**. Bulk skip was announced in 2023 for Elite and Enterprise.
- **Stop salary:** set CTC to 0, or use Stop Salary on the profile.
- **One-person off-cycle run:** "SKIP ALL EXCEPT THIS", finalise and execute, then "Resume all skipped". There is no separate off-cycle run type.
- Src: `run-payroll`; 5160688, 6998696

### LOP and attendance into pay
- Three LOP modes (Settings → Holidays, Leaves and Attendance): **Automatic** (from unpaid leave), **Suggestions** (Reports → Attendance → Payroll Adjustments, approved by hand), or **Manual** deduction.
- **Default:** if the attendance module is off, everyone counts as present on every calendar day.
- Basis: total days in the month or working days, set by the company. With the default structure, LOP is prorated on gross. With a custom structure, each component is prorated separately and statutory items are left alone.
- **LOP reversal:** enter it in the Arrears section of Edit Salary.
- Jibble and UbiAttendance can sync LOP. A Jibble sync window is up to 31 days.
- Src: `run-payroll`, `leaves`, `integrations/jibble`

### Bulk inputs
- **Bulk Additions / Deductions / LOP** (Edit Salary → Bulk Upload): an .xlsx template per month, which leaves out skipped people. A downloadable error report shows rejected rows.
- **Bulk One-Time Payment** (Payroll 2.0): **at most 500 rows**, .xlsx only, **5 MB**, applied to one chosen payroll month.
- **Bulk TDS Override** (Payroll 2.0): one override per employee per month, whole rupees, 500 employees per upload, unfinalised payroll only.
- Src: `run-payroll`, `bulk-one-time-payment`, `tds/bulk-override`

### Overtime (Payroll 2.0)
- **Formula cards:** Multiplier (1×, 1.5×, 2×, 3× or custom) or Flat ₹, per hour or per day, with an optional daily allowance.
  - Rate base: the chosen component ÷ base days ÷ hours per day (Settings → Time & Attendance → Pay Rules).
  - **A card's rate cannot be edited and disabling a card is permanent.** To change a rate, create a new card.
- **UbiAttendance mode:** four fixed types (weekday, weekend, holiday, night), one formula each for the **whole company**.
- **No overtime approval step inside Payroll**, and employees cannot raise overtime requests.
- Outputs: a day-wise and a monthly overtime register (CSV), "for the Shops and Establishment Act". The payslip shows one line per card.
- Src: `overtime-pay`

---

## 4. Salary revision and arrears
- **Individual:** People → employee → Compensation & Perquisites → REVISE COMPENSATION. Change the CTC or structure, VPF, perquisites and deductible benefits, and set an optional effective date (past, mid-month or future). NEXT shows the arrears; then CONFIRM.
- **Bulk:** Bulk Salary Revision, with one effective date for the whole upload. The template has a Default Structure sheet (CTC only) and a Custom Structure sheet (component split). You can preview the arrears and download an **arrear report**.
- **Arrears are automatic** for back-dated revisions and are added to the next payroll. They can be edited in Edit Salary → Arrears. **TDS on arrears is taken in the same month.**
- Manual, component-wise arrears are also possible. **Compliance arrears cannot be paid this way.**
- A mid-month revision is prorated. Removing a revision reverts to the old structure; if payroll already ran on it, the docs warn of manual adjustments.
- Employees see the revised CTC only after the first payroll that uses it is executed.
- With approval workflows on, the approver checklist covers the effective date, old and new CTC, arrears, variable pay and each component. After approval, **the employee's manager gets an email**.
- Src: `salary`, `run-payroll`, `approval-workflow/checklist`, `faqs/employees`

---

## 5. One-time payments, bonus, loans and advances

### One-time payments
- Pick a person and a component. Half-yearly bonus uses prorated tax; incentive and yearly use instant tax. The payment shows in a queue and a ledger, and on the next payslip.
- **Not for:** salary, a last salary, skipped salary, salary arrears, compliance or advances. **Cannot be reversed.**
- Approval workflows **cannot** be set for one-time payments or reimbursements.
- Src: `one-time-payments`, `faqs`

### Bonus module
- Set up bonus types (Settings → Bonus Types, plus custom types).
- Create a bonus from the profile with: amount; status **Yet To Be Paid** or **Paid Already (Outside XPayroll)**; payout month; TDS instant or prorated.
- **Clawback rule:** a number of months. If the person leaves within that time, it is recovered automatically as "Bonus Recovery" in F&F, and the amount can be edited.
- Bulk is possible only for bonuses **without** clawback, using the additions template.
- After payment, only the clawback period can be edited.
- Bonus is outside CTC; variable pay is inside CTC and has no clawback.
- Defaults: a bonus does not change PF. It is not in ESI wages unless "Include Payroll Additions & One-Time Payments in ESI Wages" is ticked. It can raise PT.
- **No statutory bonus (Payment of Bonus / Code on Wages) calculation was found.**
- Src: `bonus`, `faqs`

### Employee loans
- Path: Pay Employees → Loans → + ADD NEW LOAN. Enter: employee, loan name, amount, **flat or reducing interest**, rate, **perquisite %** (SBI rate minus the company rate, entered by hand), months, EMI start month. Then ADD TO PENDING LOANS → **DISBURSE LOAN** (paid from the balance, with OTP).
- Manage: **Skip EMI** (raise the EMI or add more EMIs, with a preview), **Modify Instalment Terms**, **Loan Recovery** (full or partial, recorded as recovered outside), Loan Summary report.
- Tip from the docs: set the duration to 1 month to close a loan early.
- Src: `loans`

### Salary advance
- Created by the admin, or by employees once "Let employees request salary advances" is on.
- Amount, EMI (0 means one lump-sum recovery) and remarks → pending requests → APPROVE → PAY NOW (with OTP).
- Advances paid outside the system are recorded on the profile.
- Recovered from net pay. Interest-free.
- Earned-wage access and emergency funds are offered through a partner (Jify) **[marketing]**.
- Src: `advance-salary`; razorpay.com/payroll [marketing]

---

## 6. Statutory compliance: what it pays and files itself, and what it does not

**Headline:** Razorpay logs into the government portals with the customer's stored credentials. It **pays the challans from the customer's Payroll balance** and **files the returns**. Challans for every compliance payment appear on the dashboard **by the 28th** of the month.

| Item | Calculates | Pays itself | Files itself | Gives a file only | Notes |
|---|---|---|---|---|---|
| TDS on salary | Yes | Yes (challan; CIN and debit advice under Reports → TDS) | **24Q**, quarterly, starts a week before the due date; on by default | — | Needs Income Tax portal login with **TAN** (TIN 2.0). No nil returns, **no corrections or revised returns** |
| TDS on contractors / part-time | Yes | Yes | **26Q**, only for payments made in Payroll; full vendor coverage needs the linked current account | — | Form 16A only on request through support |
| PF | Yes | Yes (resumed Feb 2025 after an Aug 2024 to Jan 2025 pause for EPFO 2FA) | Yes (ECR, monthly) | **ECR .txt by email** ("Email ECR File") for manual upload when automation fails | Needs EPFO **DSC registration** by the employer, or PF processing is blocked |
| ESI | Yes | Yes | Yes (monthly) | — | Also registers employees (IP). Multi-location ESI added Dec 2025 |
| PT | Yes (home state by default) | Yes, except **Karnataka (paused since Sep 2024)** | Yes (monthly returns) | — | Paid between the 15th and 31st of the next month, per state; annual or half-yearly states are deferred |
| LWF | Yes (deduction, company or employee level) | **No** | **No** | — | Listed as "not handled" |
| Form 16 | — | — | Generated after Q4 24Q (June/July) | — | **Unsigned by default.** For signing, the customer signs with their own tool and emails the files back |
| Form 12BB | — | — | — | Shown to employees, optional | |
| Gratuity, statutory bonus, registers | Not documented | — | — | — | Only overtime has a register |

Not handled at all: company registrations (PF/ESI/PT), bulk registrations, PF transfers and withdrawals, ESI claims, TDS correction filing, nil filings, representation, salary structuring advice. Razorpay points customers to five named CA firms for registrations. Src: `statutory-compliance`; 5203217

### 6.1 Provident Fund
- **Org settings** (Settings → Payments & Compliance Setup → PF Settings): include the employer share in CTC; include EDLI and admin charges in CTC; use **only Basic** for PF; apply the **ceiling**.
  - Default: PF on all fixed wages except HRA. If the customer changes this, Razorpay is "NOT responsible" for compliance issues.
- **Ceiling:** the docs still say ₹15,000 (₹1,800 maximum). **[stale]** A Razorpay blog (1 Oct 2026) says the ceiling is **₹25,000 from 17 Sep 2026**. For September 2026 customers chose ₹25k, ₹15k or prorated; from **October 2026 the product uses ₹25,000**.
- **Employee:** PF Status Opt In plus UAN. Registration on EPFO is shown as a manual walk-through in the docs, yet the compliance page claims automated "PF UAN registration". **[conflict]**
- **Admin charges:** EPFO minimum ₹500. If the company has **fewer than 7 employees, Razorpay bills the ₹500 separately**.
- **Late payment:** the customer pays 7Q/14B damages and interest on EPFO themselves.
- **VPF:** the employee sets the amount under Tax Deductions; it is also part of salary revision.
- Src: `provident-fund`, `faqs`, `employees/benefits`; razorpay.com/payroll/epfo-wage-ceiling-is-now-₹25000-what-employers-need-to-know

### 6.2 ESI
- Turned on per company. It then applies automatically to everyone who qualifies and **cannot be switched off for a qualifying person**. It stops only at the April or October contribution-period change.
- The docs say it is mandatory above 20 employees; the help centre says above 10. **[conflict]** (The law covers 10 or more in most states.)
- Conveyance allowance is left out of ESI wages under a Supreme Court order of 8 Mar 2021 (custom structures).
- Razorpay does not do company ESI registration. Employee registration failures appear in the **ESIC Registration Report** with remarks.
- Src: `esi`, `faqs`; 5160714, 5160717

### 6.3 TDS, regimes and Form 24Q
- The Income Tax Act 2025 section codes (s.392 salary codes 1001/1002; s.393 non-salary) are applied automatically from 1 Apr 2026, including in challans, 24Q and Form 16.
  - The docs still say "Form 16" and "24Q". **Form 130 and Form 138 are not named anywhere.**
- **TDS on bonus** is taken in the same month (worked example).
- Prorated or instant TDS is chosen per component.
- **Changing TDS** by hand is discouraged: it "prevents Payroll from filing Q4 returns and generating Form 16s for all employees". It needs an email to support, except for the Payroll 2.0 bulk override.
- **Previous-employer income:** People → employee → Past Payroll In FY → EDIT.
- **Regime:** the employee picks it once; the system suggests which is better. After that, only an admin can change it: View Tax Deductions → **Reverse Regime Selection**.
- **Q4 data rule:** active employees from the March payslip, leavers from the F&F payslip. A missing one must be filled with a **zero payslip (30/31 LOP days)**.
- TDS on Razorpay's own fees (above ₹30,000) is handled through Payroll only on an annual plan.
- An inoperative PAN causes 20% TDS and TRACES notices. Razorpay does not file revisions.
- Src: `tds`, `tds/form-24Q`, `tax-verifications/tax-codes`, `exceptional-cases`, `faqs`

### 6.4 Professional Tax
- Enable: Company Details → PT Status, then External Credentials → PT portal login, then Settings → Payments & Compliance Setup → PT Payments and Filings.
- **Home-state rule:** PT is deducted automatically only for employees in the company's address state. For other states, the admin turns PT on per employee (if registered there) or leaves it off.
- **Karnataka:** automation has been paused since Sep 2024 because of the state's 2FA. Payroll refunds the PT to the wallet and the customer files and pays on e-Prerana. The docs give a long step-by-step guide.
- Src: `professional-tax`, `faqs`; 5160719

### 6.5 LWF
- Can be enabled for the company or per employee (status, plus location = company default or a chosen state). The employer share can sit in CTC. A component can count in "LWF wage".
- The docs list 16 LWF states.
- **Payment and filing are not done.**
- Src: `statutory-compliance`, `changelog` (Jul 2024)

### 6.6 Compliance calendar and status
- There is **no compliance-calendar screen**. Due dates sit in doc tables, and pending items show in Reports → Ledger (Pending / Success).
- "Payroll sometimes makes the payment before the due date."
- Turning off a compliance-payment checkbox keeps the deduction on payslips but stops Razorpay paying it. The customer must then pay it themselves.
- "Real-time alerts on regulatory changes" **[marketing]**.
- Src: `statutory-compliance`, `faqs`; razorpay.com/payroll [marketing]

---

## 7. Investment declarations and proofs
- **Setup** (Settings → Tax Deductions Setup):
  - toggle "Allow employees to update their tax deductions";
  - verification **"Let XPayroll Verify"** (Razorpay's staff check proofs in **January**) or **"Let Organisation Verify"**;
  - financial year;
  - calculate tax on **declarations** or on **declarations with verified proofs**;
  - auto-open the declaration window for new joiners for N days;
  - the proof window opens automatically for leavers until their last working day;
  - **Disable 80G**.
- **Windows:**
  - Declaration window: always open, a date range every month, or custom ranges.
  - Proof window: always open or custom ranges, and only when the organisation verifies.
  - **Custom windows** for listed employee emails.
- **Rules:**
  - If XPayroll verifies, the proof window and the tax basis are locked to Razorpay's schedule.
  - Razorpay does **not** verify proofs for people who leave between April and December.
  - Leavers are taxed on approved amounts.
  - Delaying verification is "best efforts".
- **Employee side:** HRA (landlord PAN above ₹8,333 a month), Section 80 items, home-loan interest, LTA (journey details), flexi benefits. The screen previews tax in both regimes and the next payslip. A proof-mismatch email asks the employee to re-upload.
- **Admin verification:** Reports → Tax Deductions → PENDING → Manage proofs → Accept or Reject with an approved amount and comment, with Undo. Status moves from PENDING to COMPLETED.
- **Guidance page:** one table of component tax treatment for the old and new regimes, plus proof rules per section.
- **[stale]**
  - The employee page says the LTA block is "Jan 1, 2022 - Dec 31, 2025"; the guidance page says 2026-2029.
  - The guidance page uses ₹50 a meal and a ₹5,000 gift limit. The flexi page lists **revised FY 2026-27 limits**: ₹200 a meal, child education ₹3,000 a month, hostel ₹9,000, gifts ₹15,000, interest-free loans up to ₹2,00,000, HRA 50% in 8 cities.
- Src: `tax-deductions-setup`, `tax-deductions-setup/windows`, `tax-verifications`, `employees/declarations`, `investment-proofs-guidelines`, `employees/declarations/flexible-benefits`

---

## 8. Reimbursements
- Setup (Settings → Reimbursements Setup): enable; choose to pay **with payroll** or **ad hoc**; turn types on or off and add custom types; mark types as **Instant**; set a **monthly instant limit** (for example ₹5,000).
- **Instant reimbursement:** receipts are read by **OCR** and auto-approved within the limit, then paid within seconds. If OCR fails, an admin decides manually.
- **Normal flow:** the employee claims (type, date, description, amount, files up to 5 MB each; a second single upload overwrites the first). The manager or admin approves. Payment goes with payroll or through PAY NOW with OTP.
- **Imprest (cash advance):** a reimbursement type paid immediately. Later claims are netted against it, and any shortfall is recovered from the next net pay.
- Claims can also be made through **WhatsApp** and **Slack** (/reimburse).
- **No approval-workflow levels** for reimbursements: only role-based approval.
- [review] Asked for: a comment field when approving or rejecting reimbursements and contractor payments; reimbursement workflows felt incomplete.
- Src: `reimbursements`, `instant-reimbursement`, `employees/reimbursements`; 5178359; SoftwareSuggest [review]

---

## 9. Flexible benefits (FBP)
- **Flexi Component Library** (May 2026): Settings → Component Library → Flexible Benefits → Edit.
- Per component:
  - add to or exclude from gross;
  - **Cash or Non-cash** (cannot be changed later);
  - **Allow declaration** or **Auto-apply full amount**;
  - limit as a **maximum** or a **list of values**, in fixed ₹ or **% of Basic**;
  - exempt in the old/new regime, with the section;
  - proration (arrears "coming soon");
  - **unclaimed amount:** hold until March or release monthly as taxable. This **cannot be changed after creation**.
- **Edit rules:**
  - a new display name rewrites past payslips;
  - a gross-inclusion change applies backwards;
  - a taxability change applies to the whole FY;
  - a benefit-amount change resets every employee's declaration.
- **Employer NPS** ships pre-built and **disabled**: s.80CCD(2), up to 14% of Basic in the new regime and 10% in the old.
- **Per employee:** Allocate FBP, or Allocate & Declare (the admin can declare for them). The screen shows the tax saved.
- **Claims:** a separate **Flexible Benefits Claims** page. Up to **5 files of 4 MB** each. A claim cannot be edited or withdrawn after sending, and is paid in the next payroll.
- **Zaggle:** wallet card (food, fuel, telecom, books). The monthly FBP total is set per employee. Card KYC is needed. The delivery address cannot be changed later, and funds cannot be cashed out.
- Src: `component-library/flexible-benefits`, `compensation/flexi-benefits`, `employees/declarations/flexible-benefits`, `integrations/zaggle`, `employees/declarations/zaggle`

---

## 10. Contractor and part-time payments
- **Jul 2025 change:** "Contractor Payments" was renamed **Part-Time Employee Payments**. From **31 Jul 2025**, the wallet allows only **s.194J or no-TDS payments to personal PANs**:
  - Professional service: 10%.
  - Technical service: 2%.
  - Intern stipend: 0%.
- Vendors with a business PAN, or other TDS sections (194C and so on), now need the **linked current account**.
- Path: People → Pay Part-Time Employees. Enter the payee, gross amount, remarks and purpose. Payments can be **scheduled** and need no invoice.
- A missing PAN shows a "P" error and **blocks** the payment. Freelancers can raise payment requests.
- **26Q:** auto-filed for payments made in the system; toggle under Settings → Tax Filing.
- **TDS due date** = the 7th of the next month, counted from the invoice date or the payment date, whichever is earlier.
- **Fee:** ₹5 + GST per payment up to ₹25k, ₹10 + GST above ₹25k (since 1 Jul 2023). It is held from the balance and billed monthly.
- **Insurance does not cover contractors.** [review] One reviewer wanted it.
- Src: `part-time-employees`, `payroll-payouts`, `statutory-compliance`; 11755290, 7940980

---

## 11. Exit and full and final settlement
- Resignation module (Settings → Employee Resignation Setup):
  - The employee submits a date of resignation, reason and comments.
  - The manager or admin reviews **one request at a time**, can change the last working day (LWD), and approves or rejects.
  - **An approval cannot be undone.**
  - Admins can also start an exit with DISMISS EMPLOYEE (LWD plus reason).
- **F&F form** (Reports → Resignations → PROCESS FNF SETTLEMENT):
  - leave encashment as days or an amount;
  - additions and deductions;
  - LOP days, or a Jibble sync;
  - deductions taken from **gross or net** pay;
  - personal email (for payslips, relieving letter and Form 16);
  - then Add to Payment. **It is paid with that month's payroll execution.**
- **Automatic:** bonus clawback ("Bonus Recovery"). The form says **not** to enter loan recovery, clawback or **gratuity** here. **No gratuity calculation is documented anywhere.**
- Notice-pay recovery or payout: not documented. Enter it as a manual deduction or addition.
- A leaver's F&F payroll **cannot be redone** once executed. A missed F&F blocks the next April.
- Payment modes for F&F: NEFT (recommended) or IMPS.
- Reports: Resignation and F&F (monthly CSV). After exit: delete the employee or disable login.
- Src: `resignation`, `employees/resignation`, `run-payroll`, `bonus`, `faqs`

---

## 12. Payslips and employee self-service
- **Employee dashboard:**
  - payslips by year, with a **live preview of this month's payslip**;
  - older payslips emailed as a ZIP;
  - Form 16 (mid-June or July);
  - salary-advance requests, leave and attendance (check-in with location), reimbursements, tax declarations, resignation;
  - "Past Payroll in FY" view.
- **Channels:** **payslips through WhatsApp** (opt-in by employee and company) and Slack (/payslip, /apply-leave, /leave-balance, /reimburse, /holiday, /check-in). No native mobile app is documented.
- **Payslip contents:** additions, deductions, arrears as additions, one overtime line per card, loan EMI. The company logo is on the payslip.
- **Not documented:** password-protected payslip PDFs, payslip query tickets.
- **Bulk download:** payslips, reimbursement proofs, tax proofs and documents as a ZIP by email (up to 20 minutes).
- **Letters:** HTML templates with placeholders such as [Company_Logo] (Quick Links → Generate/edit letters). The offer letter generator and CTC calculator are **[marketing]**.
- **Employee 2FA:** off by default for employees, on for all admin roles. Email OTP or an authenticator app. Google SSO is available.
- Src: `employees/payslips-form16`, `employees`, `employees/my-profile`, `integrations/slack`, `integrations/whatsapp`, `documents-letters`, `administrator`; 6740935, 8607120

---

## 13. Salary payouts, approvals and maker-checker

### Payout mechanics
- After execution, Razorpay pays every employee directly by **IMPS** by default. It switches to **NEFT** above **₹2,00,000**, by company override, or by the employee's choice.
- Salaries reach accounts in about **8 hours** (FAQ); the docs table says 24 hours.
- Ledger statuses: Pending / In Progress / Success / Failed.
- **On failure:** the admins and the employee get an email with the reason and a **retry link**. Retry the same payment from the Ledger; no new payment is needed. If a "Success" payment has not arrived, wait 3 working days.
- No bank file is produced. Money moves inside Razorpay.
- Narration: the company name. NEFT or the current account improves it.
- Src: `payroll-payouts`, `faqs`

### Employee bank validation
- **Current account:** **penny drop** plus name matching, with auto-approval. Admins review only rejections.
- **Wallet:** the employee uploads a cancelled cheque or statement and enters an email OTP. An admin approves manually in Approvals.
- Validation re-runs on every bank change, with history kept.
- PAN and bank verification "at an extra cost" (audit page).
- Src: `employee-bank-account-validation`, `audit-reporting`

### Approval workflows (Elite and Enterprise)
- Exist only for **Edit Payroll, Finalise Payroll, Salary Revision**.
- **1 or 2 levels.** Name approvers and set a **minimum N of M** (for example any 2 of 5).
- Editing or deleting a workflow **rejects pending requests**.
- The maker **cannot approve their own request**, only withdraw it.
- Approvers can bulk approve or reject and add remarks. Statuses also show in the Audit Report.
- Src: `approval-workflow`, `approval-workflow/approvers`, `approval-workflow/checklist`, `plans`

### Money-movement controls
- **OTP 2FA** is required for payroll execution, contractor payments, advances, reimbursements, loans, user-role changes and API access (Nov 2024). Login 2FA is mandatory for admin roles (Aug 2024).
- With a **linked current account**, every Payroll payout (salary, contractor, reimbursement, advance, compliance) follows the **RazorpayX maker-checker rules by amount and approver** and waits for approval on the RazorpayX dashboard. Support can turn this off.
- Src: `changelog`, `integrations/current-account`; 5552936

### Roles
- **Built-in roles:** Administrator, Human resources, Payroll, Report Viewer, Reimbursements, Chartered Accountant.
- **Custom roles: Elite and Enterprise only**, with OTP to save.
- Access can be scoped by department, location and custom attribute (for example, an HR business partner sees only their own people).
- A user must already be a person on payroll. CA firms are added as a "Contractor" with a role.
- Src: `user-roles-workflows`, `data-security-support`; 5587301

---

## 14. Leave and attendance (only as they feed pay)
- Leave types each have: default amount; monthly increment (on the 1st, for every active employee whatever their joining date); maximum; carry-forward cap. **Carry forward is unlimited by default** if left blank.
- Renaming a leave type moves balances to the new name.
- Bulk balance update through the Leave Report CSV.
- Attendance sources: dashboard check-in; **CAMS biometric** (pushes employees to the device; one device can serve several Payroll accounts); **API**; **Jibble**; **UbiAttendance** (the built-in module must be turned off; needs API keys).
- Leave encashment is entered at F&F only. No yearly encashment run is documented.
- Src: `leaves`, `attendance`, `integrations/jibble`, `integrations/ubitech`

---

## 15. Integrations, accounting and API
- **HRMS** (extra cost): Darwinbox, SAP SuccessFactors, Oracle HCM, PeopleStrong, Keka, greytHR, Zoho People. "45+ integration partners" and "over 25 HRMS partners" **[marketing]**.
- **Attendance:** Jibble, CAMS, UbiAttendance (Jibble and Ubitech are named on the marketing page).
- **Insurance:**
  - **Plum**, under a master policy held by Razorpay. Needs 2+ employees for Starter and 5+ for Essential or Premium, and all salary and compliance must run through Payroll. Parents must number at least 1.6× the employees covered.
  - **Pazcare**, through an API key.
- **Other:** BGV (SpringVerify), Zaggle, Slack, WhatsApp, salary benchmarking and EWA (Jify) **[marketing]**.
- **Accounting:**
  - **QuickBooks:** direct integration (help articles from 2021). It posts Payment and Expense entries daily into an "XPayroll Bank a/c" chart of accounts; the first sync is within 2 hours.
  - **Tally:** only through the RazorpayX **current-account bank-statement sync**. Payroll debits arrive as bank lines that the customer books by hand; there are no salary journal vouchers.
  - **Zoho Books:** only through the RazorpayX payouts sync. Payouts are recorded as expenses, with purpose rules (for example "Payslip" → Employee Costs).
  - **No journal file export** (cost-centre or GL-wise) is documented.
  - [review] Users ask for better Zoho Books and GST integration.
- **API:** "General Payroll APIs" and "Payroll Partners APIs", plus webhooks on all plans. API access is granted by support. Example permissions: add additions and deductions, modify attendance, view profiles.
- Src: `integrations`, `integrations/insurance/plum`, `integrations/insurance/pazcare`, `faqs`, `plans`; 5160654-5160661; razorpay.com/docs/x/accounting/zohobooks/payouts; razorpay.com/docs/x/accounting/tally/account-statement

---

## 16. Reports, audit and security
- **Built-in reports:** see the Quick map. Salary Register exports CSV and payslips. Custom reports are made "on demand" by Razorpay staff (Elite and up, extra charge).
- **Audit:** an "Audit trails for all changes", plus an Audit Report of approval statuses. No detail is given on retention or export.
- **Security:**
  - SOC 2, PCI DSS, ISO/IEC 27001:2022 **[marketing]**;
  - hosted on AWS in India, with backups every few hours (2021 article);
  - only the payroll team inside Razorpay can see the data;
  - Google SSO; 2FA.
- **Multiple legal entities:** **not documented.** The docs speak of "more than one account on Payroll" (for example, one biometric device across accounts), which suggests one account per entity.
- Src: `audit-reporting`, `data-security-support`; 5819175; razorpay.com/payroll [marketing]

---

## 17. Pricing and plans
| | Prime | Elite | Enterprise |
|---|---|---|---|
| Pricing page **[marketing]** | **₹3,499/month, up to 20 employees** | **₹6,499/month for 50** (₹9,499 struck out), up to 100 | Quote (100+) |
| Extra employee | ₹150/employee/month | ₹150/employee/month | — |
| Docs plan page | "11-30 employees" | "31-1000" | "1001+" |
- GST of 18% is extra. Prices are monthly figures; annual and semi-annual billing options exist. Offers seen: "3 months free" (festive) and "1 month free + 20% off" **[marketing]**.
- The docs plan page and the pricing page give different employee bands. **[conflict]**
- **Prime lacks:** custom roles, approval workflows, a relationship manager and custom reports. Bulk skip was Elite and up (2023).
- Prime is "Limited" for advanced payroll, expenses, support and integrations **[marketing]**.
- **On every plan:** compliance pay and file, Form 16, loans, advances, FBP, bonus, proof verification, basic attendance, shifts, WhatsApp and Slack payslips, API and webhooks.
- **Extra cost:** implementation support, third-party HRMS and attendance integrations (free on Elite for 100+ employees), insurance, BGV, a relationship manager (free on Elite for 100+), part-time payments (per payment).
- **Billing rules:**
  - An annual plan cannot move to monthly early.
  - **No refund** when leaving mid-year.
  - Extra employees are billed monthly; fewer employees earn free months "after the 14th month".
- Support: email (xpayroll@razorpay.com) and chat. A "30-minute first response" claim is made on the enterprise page **[marketing]**.
- Src: `plans`; razorpay.com/payroll/pricing/ [marketing]

---

## 18. Limits and known gaps (from the docs)
- No state **minimum-wage** check. No labour-code wage test. No statutory-bonus, gratuity or statutory-register calculation (only an overtime register).
- **LWF is not paid or filed.** **Karnataka PT is not automated** (since Sep 2024). PF automation depends on the employer's EPFO DSC and stored logins. Automation broke twice when portals added 2FA (PF Aug 2024 to Feb 2025; Karnataka PT, still paused).
- **No TDS corrections or revised returns**, and no nil returns. A manual TDS change blocks Q4 and Form 16 for everyone. **Form 16 is unsigned unless the customer signs the files by email.** Form 130 and Form 138 are not named.
- Only **one month finalised at a time**. **No change and no reversal after execution.** Off-cycle runs mean "skip all except one".
- Approval workflows cover only three actions and need Elite. One-time payments and reimbursements cannot be routed through a workflow.
- Money must sit with Razorpay (wallet, loaded 24 hours ahead) or in a RazorpayX current account. **No other bank can be linked, and there is no bank-file option.** Vendor payments require the current account.
- **No documented multi-entity setup**, no native mobile app, no password-protected payslips, no payslip query desk, no AI features.
- Employees outside the home state get no PT unless set by hand.
- Docs contain stale and conflicting values: PF ceiling, LTA block, meal limits, ESI coverage threshold, ESI due date, plan bands.
- Bulk uploads: 500 rows, 5 MB, .xlsx.
- [review] Support is hard to reach by phone; reports are weak; it locks the customer into the Razorpay ecosystem; HR depth (for example an org chart) is thin.

---

## Things RazorpayX does that a small/mid Indian company would care about
1. **Pays salaries and challans for you, end to end.** One OTP after Finalise sends money to every employee (IMPS, NEFT above ₹2 lakh) and later pays TDS, PF, ESI and PT from the same balance. Challans appear in the product by the 28th. This is the main reason companies buy it, and the bar for YukthiX's partner payouts (answer 3242).
2. **Files the returns too:** 24Q quarterly (on by default), 26Q for payments made in the product, PF ECR, ESI and PT monthly. Form 16 is produced after Q4. Customers only store portal logins.
3. **Failed payments retry with one click** from an email or the Ledger, without building a new batch. Penny-drop bank checks (with the current account) stop salary going to the wrong account.
4. **Guard rails before money moves:**
   - one-month-at-a-time finalisation;
   - March and April ordering rules for Form 16;
   - a Finalisation Error Report (negative net pay, missing March or F&F);
   - a Missing Information chase email;
   - the rupee-exact PF match check;
   - negative Special Allowance blocks instead of silently cutting Basic.
5. **Arrears handled automatically** from back-dated revisions, single or bulk, with an arrear report and TDS in the same month. Revisions can be scheduled for future dates.
6. **Cheap entry price:** ₹3,499 a month for 20 people, ₹150 per extra employee. Compliance, Form 16, loans, FBP and proof checks are included on every plan.
7. **Razorpay staff verify investment proofs in January** ("Let XPayroll Verify"). Small companies with no payroll team value this.
8. **Practical money extras:** loans with flat or reducing interest and a perquisite rate; salary advances; **imprest** netted against later claims; **instant OCR-approved reimbursements** with a monthly cap; bonus **clawback** recovered in F&F automatically.
9. **Modern FBP:** declare or auto-apply, % of Basic caps, hold or release unclaimed amounts, Employer NPS pre-built at 14% of Basic. The FY 2026-27 limit changes are already listed.
10. **Overtime calculated from formula cards** with a day-wise register for the Shops and Establishments Act. Useful for factory and retail staff.
11. **Pay part-time staff, interns and freelancers** with the right 194J TDS and an automatic 26Q, at ₹5 or ₹10 a payment.
12. **Employees self-serve on WhatsApp and Slack** (payslips, claims, leave), plus a live preview of this month's payslip.
13. **Ships statutory changes as settings:** the PF ₹25,000 ceiling (with a September 2026 proration choice) and the new s.392 section codes were applied without customer work.

**What it does not do, which YukthiX can win on:**
- LWF payment and filing;
- Karnataka PT;
- TDS corrections;
- signed Form 16 / Form 130 by default;
- minimum-wage, gratuity and statutory-bonus calculation;
- labour-code wage checks;
- multi-entity;
- approval workflows on every money action and on every plan;
- any bank (file or API) rather than only Razorpay's;
- journal exports for Tally and Zoho;
- a real compliance calendar screen.
