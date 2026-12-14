# greytHR: Payroll, a deep dive

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms, downloads or tool installs were used. I did not download the greytHR Form 16 digital signer.

## Method and sources

- **Admin help centre** (`https://www.greythr.com/help-admin/`). I read the full article list from the Gatsby page-data JSON (topic pages show only 16 links), then read the article bodies as text. Topics: payroll, payroll-settings, payroll-reports, statutory-compliance-reports, greythr-integrations, greythr-pro, workflows, request-hub, request-hub-use-cases, core-hr (salary, bonus, fines).
- **Monthly release digests** (Apr 2024 to Oct 2026). I pulled every payroll, tax and statutory line.
- **greythr.com payroll pages**, marked [marketing]. Review sites only through search snippets, marked [review].
- Pages read: about 60 payroll help articles read in depth (out of about 110 downloaded), plus the 29 release digests that all three notes share.
- Not read closely: payslip template gallery images, the budget-change pages for FY 2024-25 and 2025-26 (older tax years), ClearTax, Xero and Unite integration pages, and some single-report pages (YTD, CTC payslip). The plan comparison is only images.

Base URL for the paths below: `https://www.greythr.com/help-admin/`.

## Quick map (where things live)

| Need | Nav path |
|---|---|
| Payroll, tax, reimbursement, settlement, FBP, automation and payslip preferences | Settings icon > System Settings > Payroll > Payroll Preferences |
| JV template | Settings > System Settings > Payroll > JV Template |
| PT slabs and locations, LWF policies, filing locations | Settings > System Settings > Payroll (PT Slabs / PT Location / LWF Policies / PF, PT, ESI & LWF Filing Location) |
| Form 16, Form 138 (24Q), 12BA mapping | Settings > System Settings > Income Tax > Form 16 Options / Form 138 (Form 24Q) / Form 12BA Mapping |
| Pay items and groups (salary components) | 9 dots > Payroll > Setup > Payroll Repository / Pay Item Groups |
| Month overview, lock, cut-offs | 9 dots > Payroll > Main > Overview |
| Salary, LOP, arrears, loans, reimbursement, income tax, F&F | 9 dots > Payroll > Payroll Inputs > Salary / LOP Days / Arrears / Loan / Reimbursement / Income Tax / Final Settlement / Resettlement / Release Salary |
| Run payroll | 9 dots > Payroll > Process > Payroll Process / Payroll Release |
| Bank files, payslips, JV | 9 dots > Payroll > Payout > Bank Transfer / Payslips / Accounts JV / Cheque-Cash Statement |
| IT declarations, POI, FBP, PAN, PF KYC, Form 16, 24Q, remittances, bank verification | 9 dots > Payroll > Admin > ... |
| Statutory and payroll reports | Reports > Reports Gallery |

---

## 1. Salary structure

- **Pay items** live in the **Payroll Repository** (Payroll > Setup). Each item has an output type and flags (for example "Exclude from special allowance calculation"; "Add this as a Bank Transfer Type").
- **Pay Item Groups** bundle items.
- **Salary page** (Payroll > Payroll Inputs > Salary):
  - add salary for a new joiner by **annual or monthly CTC**
  - **revise** by amount or by %
  - component history
  - edit or override a component between two dates (for example gratuity)
  - **one-time income or deduction**
  - process one employee alone
  - preview the payslip
- **Payroll Preferences** set the salary type and CTC type, the **total cost (CTC) component**, and which components count in CTC.
- **Code on Wages 2019 (effective 21 Nov 2025):**
  - Basic plus DA plus retaining allowance must be **at least 50%** of pay. Any excess allowance is added back to wages for PF and gratuity.
  - greytHR **does not restructure salaries automatically**. It gives configuration and asks the employer to decide.
  - It offers: lock past payrolls, a snapshot before changes, **2-day F&F alerts**, and **gratuity after 1 year for fixed-term employees**.
- **Revision tools:**
  - **Revision Planner:** what-if by salary band.
  - **Salary revision workflow** in Request Hub (Oct-Nov 2025, bulk in Jan 2026, linked to performance reviews).
  - Revision analytics. Employee salary page with peer comparison. Revision history.
- URLs: payroll/manage-employee-salary-structure, payroll-settings/create-edit-pay-item-group, payroll-settings/customize-payroll-preferences, statutory-compliance-reports/code-on-wages-2019-guide, payroll/plan-employee-salary-revision, request-hub/salary-revision-workflow-greythr, payroll/approve-reject-salary-revisions, payroll/salary-revision-analytics-view, payroll/employee-salary-revision-history, core-hr/manage-employee-salary-details

## 2. Payroll preferences (selected switches)

- Individual payslip PDFs or one combined PDF.
- **Marginal relief** in income tax on or off.
- **Arrear on arrear** on or off.
- Payslip file name: prefix, employee field, suffix.
- **Automatic payroll inputs cut-off** on a set date.
- **Payslip PDF password.**
- **Reimbursement declaration consent message** (required before a claim).
- **Settlement payslip format** and file name.
- **ESS export payslips:** employees can download many months as PDF, or send them to their official or personal email.
- **"Enable backdated payroll years":** up to 2 years back. It **can't be undone** (Jul 2026).
- URLs: payroll-settings/customize-payroll-preferences

## 3. The monthly run

- **Overview** (Payroll > Main > Overview):
  - create the month
  - set cut-off dates
  - lock and unlock payroll and inputs
  - release or hold the IT statement (needs a lock first)
  - lock the reimbursement claim date
- **Status cards:** negative salary, stop salary, settled, hold payout, payout pending, locations with no PT state. There is an "Update" button (Jul 2026) and "Optimise Payroll" (May 2026).
- **Payroll Process:** a checklist run or a quick process. Reprocess as often as needed until locked.
- **Payroll Release:** locks the month and **publishes payslips** to selected employees.
- **Webhooks** fire on payroll process and on lock (Apr 2026).
- **Payroll calendar** (greytHR Pro): plan and track the monthly steps. Pro also has a payroll insights dashboard.
- URLs: payroll/view-payroll-summary-glance, payroll/process-employee-payroll, payroll/lock-payroll-release-payslips, greythr-pro/setup-track-payroll-calendar, greythr-pro/payroll-insights-dashboard

## 4. LOP (loss of pay)

- **LOP Days** page: enter by hand, or take them from attendance. When they come from attendance the page is read-only (setting "Attendance LOPs").
- **LOP reversal** gives back days deducted in an earlier month.
- **Retrospective LOP** for a past month.
- **Date-wise LOP:** one-time, **can't be undone**, confirmed by typing CONFIRM. It values each LOP date by the days in its own month. Worked example in the article: consolidated ₹2,643.08 against date-wise ₹2,580.64.
- LOP APIs (Sep 2025).
- URLs: payroll/manage-employee-lop-days, payroll/track-employee-lop-days, payroll/add-retrospective-lop

## 5. Arrears and supplementary payroll

- **Arrears:** worked out in batches for back-dated revisions. New joiner arrears. Arrear on arrear is optional (section 2). More arrears options for special allowance (Feb 2026).
- **Supplementary payroll** (switched on by support):
  - an extra **pre-regular or post-regular** run in the same month; only the difference is paid
  - **one open run at a time**, latest month only
  - **locking can't be undone**
  - no salary revision in a pre-regular run, and no category change in a post-regular run
  - negative or zero net pay must be acknowledged
  - bank transfer batches are grouped by run
- URLs: payroll/calculate-process-employee-arrears, payroll/supplementary-payroll-greythr

## 6. Stop, hold and release

- **Stop salary processing** (for example absconding or long leave): nothing is computed.
- **Hold salary payout:** statutory deductions are still computed. Only the payout is held.
- **Release salary:** the held amount is paid with the next salary. It is **not taxed again** in the current month. It can be held again later.
- URLs: payroll/stop-employee-salary-processing, payroll/hold-employee-salary-payout, payroll/release-employee-held-salary

## 7. Statutory: PF, ESI, PT, LWF

- **Filing locations:** one page for PF, PT, ESI and LWF. Each location is mapped to branches and has its own codes. These feed the statutory reports.
- **PF:**
  - **Wage ceiling raised from ₹15,000 to ₹25,000** by notification dated 17 Sep 2026. greytHR lets the admin pick Sep or Oct 2026 as the start month.
  - The article explains: new members join from 17 Sep 2026; EPS eligibility must be checked separately; the employer's share can't be recovered from the employee; the September ECR due date moved to 31 Oct 2026; no PF arrears for September in October.
  - **PF KYC mapping** builds the text file for the EPFO portal, one document type at a time (UAN, then identity, then verified documents).
  - **PF YTD statement.** VPF changes through a Request Hub workflow.
- **ESI:** monthly statement, challan report, upload format, Form 7 half-yearly.
- **PT:**
  - **State slabs** are kept by greytHR and can be edited (salary from and till, amount, deduction month).
  - **PT location** maps each work location to a state, with an "Exclude from PT" flag.
  - Slab changes are pushed out automatically (Karnataka, Assam, Tripura, Kerala). **Odisha stopped PT from 1 Apr 2026.**
- **LWF:** state policies (frequency, start month, limits, employee and employer amounts) are visible to the admin and updated by greytHR (Maharashtra, West Bengal, Haryana, Karnataka in 2026).
- **Remittances:** record the challan bank, date and amount for each PF, ESI and PT payment.
- **Fines and damages register** (fines for regular staff, damages for contract staff, recovered in instalments).
- URLs: payroll-settings/add-edit-filing-location, payroll/epf-wage-ceiling-increase, payroll/pf-kyc-mapping-guide, payroll/download-employee-pf-ytd-statement, request-hub-use-cases/vpf-deduction-request-guide, payroll-settings/update-professional-tax-slabs, payroll-settings/map-professional-tax-location, payroll-settings/view-lwf-policies-admin, payroll/record-remittance-details, core-hr/record-employee-fines-damages

## 8. Statutory returns and registers

- **Reports Gallery, statutory section:**
  - **PF:** ECR format, monthly statement, summary, Form 3A, 5, 6A, 10, 10C, 12A, 19.
  - **ESI:** challan, monthly statement, summary, upload format, Form 7.
  - **PT:** monthly statement (any state).
  - **Bonus Act:** Form C.
  - **Maternity Benefit Act:** Form A muster roll.
  - **Minimum wages (Andhra Pradesh):** Form V, X and III.
  - **Karnataka:** Form T. **Tamil Nadu:** Form U, Form IV/A, Form XXVII.
  - Form II muster-cum-wage register.
  - **CLRA central:** Forms XII to XVI. **CLRA Haryana:** Forms VIII to XIX. **CLRA Tamil Nadu:** Forms XXVI and XXVII.
- Form III minimum wages return (Aug 2025). CLRA Forms I, V, XXIX added in 2026.
- The **Payroll Anomalies report** flags odd values before you lock.
- Custom reports come from the Reports Gallery and Query Builder.
- **Minimum wage:** the docs show **registers and returns**. I found no rule that **blocks or warns when pay is below the state minimum**. The Code on Wages guide says state minimum wages need "employer-defined configurations".
- URLs: statutory-compliance-reports/generate-statutory-compliance-reports, payroll-reports/payroll-reports

## 9. Income tax (TDS)

- **IT declaration** (Payroll > Admin > Employee IT Declaration):
  - **release** to employees at the start of the year
  - lock (can be automated on a date)
  - **consider** (approve), export, send reminders
- On the admin's IT Declaration page: up to **4 plans** per employee, with an **old versus new regime comparison** and a "maximum benefit" tag. Plans the admin creates are approved automatically. Importer for declarations.
- **Income Tax page** (Payroll > Payroll Inputs):
  - tabs for income, **previous employer income** (for mid-year joiners), exemptions (HRA with monthly rent; LTA), perquisites, Chapter VI-A deductions, other income, house property (lender name and PAN), regime, and result (tax, surcharge, cess, months remaining)
  - preview or download
- **POI (proof of investment)** (Payroll > Admin > POI Overview):
  - **settings:** family details mandatory, instructions, previous employer income allowed, **re-release requests** (with auto-approve and a last date), attachments (mandatory or optional, per section or common), regime change at POI time, declaration note
  - **flow:** release, review item by item (accept, reject with remark, re-release), push to payroll, review again, re-consider, delete, bulk upload proofs, download proofs, Excel export
  - **POI restriction for the new regime** (Nov 2024)
- **TCS/TDS declaration** (Dec 2024). **Income tax deduction** request workflow.
- **IT Act 2025 and IT Rules 2026 (from Apr 2026):**
  - "Tax Year" replaces "Financial Year"
  - sections renumbered (80C becomes 123)
  - **Form 12BB becomes Form 124**
  - **metro HRA cities go from 4 to 8** (Bengaluru, Hyderabad, Pune and Ahmedabad added; worked out from the declared PIN code, old regime only)
  - **loan perquisite threshold goes from ₹20,000 to ₹2,00,000**, checked monthly on the total across all loans
  - other perquisite limits changed by support on request
- **PAN status:**
  - statuses: applied, not available, inoperative, verified, not verified
  - PAN-Aadhaar link Yes or No
  - **bulk PAN-Aadhaar check at ₹5 per check** (100 at a time)
  - an inoperative PAN means higher TDS
- Employee IT statement; IT reports.
- URLs: payroll/manage-it-declarations, payroll/declare-income-tax-employee, payroll/import-it-declarations, payroll/view-edit-income-tax-components, payroll/customize-poi-settings, payroll/release-manage-poi-forms, payroll/manage-poi-forms-admin, payroll/manage-poi-submissions-admin, payroll/manage-poi-payroll-processing, payroll/restrict-poi-new-tax-regime, payroll/it-rules-2026-key-changes, payroll/manage-employee-pan-status, payroll/view-income-tax-slabs, request-hub-use-cases/income-tax-deduction-workflow, payroll-reports/income-tax-reports-access

## 10. Year-end tax forms (Form 16, Form 138 / 24Q, 12BA)

- **Form 138 (was Form 24Q)** (Payroll > Admin > Form 138):
  - Four quarter cards. Set the return particulars, deductor details and responsible person.
  - **Preferences:** suppress zero gross, suppress zero IT, exclude employees with no PAN and zero tax.
  - **Add and allocate challans** per month.
  - **Upload the CSI file** (downloaded by the admin from the e-Filing portal), then **generate the FVU** (FVU 1.1 since Jul 2026).
  - File Annexure II in Q4.
- **Form 16:**
  - Download **Part A from TRACES** (greytHR links out; the admin logs in there).
  - Upload Part A and Part B ZIP or PDF. greytHR merges them.
  - **Digitally sign** with the **greytHR Digital Signer** (a Windows app plus a DSC eToken).
  - Email to employees.
  - Form 16 options: responsible person, signing place, Part B layout, commissioner details.
  - There is a **Form 16 generation workflow**.
- **Form 12BA:** map perquisite and recovery items.
- URLs: payroll-settings/configure-form-24q-settings, payroll/generate-form-24q-guide, payroll/download-csi-file-guide, payroll-settings/configure-form-16-options, payroll/generate-form-16-greythr, workflows/form-16-generation-workflow, payroll-settings/map-form-12ba-components

## 11. Flexible benefits (FBP)

- **FBP Planner** (Payroll > Admin) with tabs Create and Release, View Plan, Release, Lock/Consider, Considered Plans.
- Create on the employee's behalf, or release it to them. Item-wise release is optional. Reminders.
- Lock and consider; after that the employee can't change it. The admin can edit the full allocation.
- Can **block lowering the VPF amount** in the same VPF year (change-over month setting).
- FBP components can be **excluded from the special allowance** calculation. FBP can include a % NPS component.
- URLs: payroll/create-release-fbp-plan, payroll/manage-flexible-benefits-plan, payroll/declare-fbp-employee-admin

## 12. Loans and salary advance

- **Loan page** (Payroll > Payroll Inputs > Loan):
  - date, amount, **interest %**, number of instalments; the EMI and end date are filled in for you
  - demand promissory note flag
  - **a new loan only after the previous one is closed**
  - **manual repayments** (cheque or bank, split into principal and interest)
  - **revise** the loan (top-up)
- **Loan workflow:**
  - 1 to 5 levels, attachments and remarks mandatory or not
  - **disbursement details required to approve** (done by the last reviewer)
  - managers can apply on behalf (User Roles)
- **Perquisite on a concessional loan** handled in tax (₹2,00,000 threshold from Apr 2026).
- Loan statement; MIS loan reports.
- **Salary advance (earned wage access)** through partner apps in the marketplace.
- URLs: payroll/manage-employee-loans, payroll-settings/enable-loan-workflow-feature, workflows/setup-loan-workflow-greythr, workflows/setup-loan-workflow-policy, payroll/view-download-employee-loan-statement, payroll-reports/mis-loan-reports-access, greythr-integrations/advance-salary-apps-greythr

## 13. Reimbursements

- **Claim items and claim groups** (Settings): the types (fuel, phone, medical, etc.), with fields per group.
- **Reimbursement page** (Payroll > Payroll Inputs):
  - add a claim on behalf of an employee (type, amount, status, remarks)
  - **raise the entitlement** for an employee
- **Claim cut-off date** each month (Overview or Preferences). Admins can still add claims after it.
- **Reviewer** assignment, and a **reimbursement workflow**.
- **Declaration consent** text is required before a claim (Preferences).
- Paid with salary. There is a **separate reimbursement payslip** and a reimbursement statement.
- A separate Expense module exists (not covered here).
- URLs: payroll-settings/add-claim-items-organization, payroll-settings/manage-claims-group-fields, payroll/claim-reimbursement-employee, payroll/lock-reimbursement-claim-date, payroll-settings/assign-reimbursement-claims-reviewer, workflows/reimbursement-workflow-guide, payroll/view-download-reimbursement-payslip, payroll/view-download-reimbursement-statement

## 14. Full and final settlement

- **Final Settlement** (Payroll > Payroll Inputs). It is a 6-step form:
  1. separated employee
  2. resignation date
  3. **notice pay** (notice required, shortfall days worked out)
  4. **work days**
  5. **leave encashment**
  6. remarks, including the IT declaration choice
- Lock or unlock, edit, delete, download.
- **POI must be closed first.** Bulk settlement through Excel import. Exclude a month by setting work days to 0.
- **Resettlement** fixes a settled amount later (date, reason, settlement payslip preview).
- **Contract to permanent:** settle the contract record first, then add the person as a new employee (to keep tax right).
- **Settlement payslip** with its own format.
- **Code on Wages: F&F within 2 working days.** greytHR offers 2-day alerts, resignation workflows, department clearance and an exit dashboard. It does not enforce the deadline.
- Leave Recalculator before F&F (see the leave note).
- URLs: payroll/employee-final-settlement-process, payroll/process-employee-resettlement, payroll/settle-contract-employee-process

## 15. Payslips

- **Payslips page** (Payroll > Payout > Payslips):
  - one combined PDF or a ZIP of single files; email to employees
  - several months at once (last 3 or 6, or a date range)
  - **separate reimbursement, overtime and settlement payslips**
- **Page layout** editor (header, footer) and a **payslip template gallery**.
- Payslip PDF password. File name pattern. **CTC payslip**, **YTD summary**, **OT register**.
- ESS: employees download or email many months at once (Jul 2025).
- URLs: payroll/generate-send-employee-payslips, payroll-settings/customize-payslip-page-layout, payroll/payslip-template-gallery-access, payroll/view-download-employee-payslip, payroll/view-download-ctc-payslip, payroll/view-download-ytd-summary, payroll/view-download-overtime-payslip, payroll/view-download-overtime-register

## 16. Bank transfer and payout

- **Bank Transfer** (Payroll > Payout). A 3-step batch:
  1. **set up:** a unique name per payroll month, component, bank template
  2. **select employees:** anyone with **missing IFSC or account number is excluded and listed**; nobody can be in two batches for the same payroll
  3. **configure:** file name, **any file extension** (.csv, .txt, .xml or bank-specific), template fields, and "Make this public" for other admins
- Download the bank file, export the batch to Excel. Delete a batch (can't be undone; the employees go back to pending).
- **greytHR doesn't connect to the bank** (one exception: HSBC PayNow salary dispersal).
- Only employees with payment type = bank transfer are included. **Cheque and cash statement** for the rest.
- **Penny-drop bank verification** at **₹15 per check** (India accounts only). Statuses: not verified, verified by penny drop, failed (with a reason). It must be redone after any change to the account details.
- Bank master synced from Razorpay. Account numbers up to 34 characters.
- **Reports:** payment register, bank transfer advice and statement, payroll transfer reconciliation, transfer summaries, **duplicate report** (same bank account, PAN or ESI number), hold-release report.
- URLs: payroll/manage-employee-salary-transfer, payroll/hsbc-paynow-salary-dispersion, payroll/download-cheque-cash-statement, payroll/verify-employee-bank-accounts, payroll-reports/payroll-reports

## 17. Accounting and reports

- **Accounts JV:** create, export or cancel the month's journal voucher from a **JV template**. Sync to **Tally**, Zoho Books and Xero.
- **Payroll reports:**
  - **difference report** (month against month)
  - payroll statement, quick salary statement
  - salary register, salary bill register, monthly salary statement
  - bonus register
  - payroll anomalies
  - reports monitoring
- URLs: payroll/generate-journal-voucher, payroll-settings/customize-jv-template-greythr, greythr-integrations/automate-payroll-jv-sync-tally, greythr-integrations/xero-payroll-integration, payroll/payroll-difference-report-guide, payroll/generate-payroll-statement-guide, payroll/download-quick-salary-statement, payroll-reports/payroll-reports-monitoring, core-hr/manage-employee-bonus-details

## 18. Plans

- Payroll is in **Essential** (₹3,495 per month for 50 employees, plus ₹45 for each extra employee) [marketing, see people-deep-greythr.md].
- Paid per use: penny drop ₹15 and PAN-Aadhaar ₹5 per check.
- Supplementary payroll, backdated years and several statutory items are switched on by support.

---

## Strengths

- **Statutory updates pushed for you:** PT and LWF slabs, the EPF ceiling change, IT Act 2025 renaming, Form 138 / FVU, metro HRA by PIN code. Each comes with a plain-English article.
- **Broad register library:** PF, ESI, PT, Bonus, Maternity, state S&E, minimum wage and CLRA forms out of the box.
- **Full TDS cycle:** declarations with regime comparison, POI with item-level review, previous employer income, quarterly return with CSI and FVU, Form 16 merge and signing.
- **Safe payout:** batch checks for missing bank details, penny-drop verification, duplicate-account report, hold versus stop.
- **Supplementary runs and date-wise LOP** for awkward months.
- **F&F in one guided form,** plus resettlement.

## Weaknesses and gaps

From the docs (my reading):
- **No bank integration** (file download only, except HSBC). No direct EPFO, ESIC or TRACES filing; the admin uploads files to the portals.
- **Form 16 signing needs a Windows app and an eToken** on the admin's PC.
- **No minimum-wage check** on salaries that I could find; only registers.
- **Code on Wages is "configure it yourself":** no automatic check of the 50% rule.
- **Many one-way switches:** date-wise LOP, backdated years and supplementary lock can't be undone.
- Statutory state forms are uneven (Andhra Pradesh, Karnataka, Tamil Nadu and Haryana are well covered; others are not listed).
- Lots of features need support to switch on. Per-check fees add cost.

From reviews [review]:
- Payroll and statutory accuracy are the most praised parts.
- Complaints: slow at month end, support delays during payroll week, reports hard to customise, and needing tickets for setup changes.

## Things greytHR does that a small/mid Indian company would care about

1. **PF, ESI, PT and LWF worked out and kept up to date** by the vendor, including state PT slab changes and the new ₹25,000 PF ceiling.
2. **ECR file and monthly challans/statements** ready to upload, and a **remittance log** to show the auditor.
3. **Income tax both regimes** with a comparison for each employee, **declaration then proof** windows, and reminders.
4. **Form 16 and the quarterly TDS return** from inside the payroll tool.
5. **Bank file in the bank's format,** with checks for missing IFSC and **penny-drop verification** so salary doesn't bounce.
6. **LOP straight from attendance,** with a reprocess warning if attendance changes.
7. **Arrears for back-dated hikes** and an **extra (supplementary) run** when someone is missed.
8. **Hold salary** for absconding staff while statutory still runs; release it later.
9. **Loans with EMI and interest,** and **reimbursements with a monthly cut-off**, paid with salary on separate payslips.
10. **F&F with notice shortfall and leave encashment** in one form, and a 2-day alert for the new labour code.
11. **State registers for inspections** (S&E, minimum wages, CLRA for contract labour).
12. **JV to Tally** for the accountant.
13. **Payslips by email with a PDF password,** and employees can download past months themselves.
