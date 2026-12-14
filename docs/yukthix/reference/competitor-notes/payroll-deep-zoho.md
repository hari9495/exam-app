# Zoho Payroll (India): deep dive (14 Dec 2026)

Scope: Zoho Payroll India edition (`payroll.zoho.in`). Covers setup gates, pay schedules, salary components and templates, pay runs (regular, off-cycle, one-time, final settlement, resettlement), LOP and arrears, statutory (EPF, ESI, PT, LWF, statutory bonus, gratuity), income tax (regimes, declarations, proofs, perquisites), TDS liabilities and challans, Form 24Q / Form 16 (now Form 138 / Form 130), reimbursements and FBP, loans, salary revisions, exits and F&F, payslips and letters, bank payments, approvals and roles, reports, portal, integrations and pricing.

## Method and sources

- Same method as `people-deep-zoho.md`: public pages only, no sign-ups, logins, trials, forms or downloads.
- Main sources: Zoho Payroll India help (`zoho.com/in/payroll/help/employer/...`) and knowledge base (`zoho.com/in/payroll/kb/...`): pay runs, employee exits, other actions, statutory components, Form 24Q, challans, Form 16 (search snippets), POI, loans, approvals, arrears, People integration, leave types.
- Release notes: `zoho.com/in/payroll/whats-new/` (Jan 2025-Sep 2026) and the community post "Zoho Payroll: Product Updates - Q3, FY2026".
- Marketing pages: features, FAQ, pricing comparison, F&F academy article. Marked [marketing].
- Review snippets from G2, Capterra, Geekflare through search only. Marked [review].
- The founder's look-only walk-through of a test org in `zoho-payroll-pages.md` (17 Nov 2026), marked [seen].
- Key: "Help/..." = `https://www.zoho.com/in/payroll/help/employer/...`; "KB/..." = `https://www.zoho.com/in/payroll/kb/...`.
- Could not access: the help index page (`/help/employer/`, HTTP 403), the Form 16 article body (search snippet only), the withhold-and-release salary page, prior-payroll page, direct deposit pages, ECR/ESI return how-to pages, G2/Capterra full text.
- Law changes reflected by Zoho in 2026 (not checked against government sources): new Income Tax Act 2025 (Form 16 → Form 130, Form 24Q → Form 138, 80C → Section 123), EPF wage ceiling ₹15,000 → ₹25,000 from 17 Sep 2026, Labour Codes "in effect 21 Nov 2025", higher car perquisite values and ₹2,00,000 loan perquisite exemption from 1 Apr 2026.

---

## Quick map (where things live)

| Area | Path |
|---|---|
| Setup checklist (8 steps) | Dashboard (before the first pay run) [seen] |
| Org tax details (PAN gate) | Settings > Taxes > Tax Details |
| Pay schedule | Settings > Setup & Configurations > Pay Schedule |
| Statutory | Settings > Statutory Components (EPF, ESI, Professional Tax, LWF, Statutory Bonus tabs) |
| Salary components | Settings > Salary Components (Earnings, Deductions, Benefits, Reimbursements) |
| Salary templates | Settings > Customisations > Salary Templates |
| Declarations, FBP, claims cut-off | Settings > Claims and Declarations; Settings > Preferences > IT Declaration & POI Submission |
| Approvals config | Settings > General > Pay Runs / Salary Revisions (Simple, Multi-level, Custom) |
| Pay runs | Pay Runs > Run Payroll / Payroll History; drop-down for Off-cycle, One-time, Resettlement |
| Approvals inbox | Approvals > Reimbursements / Proof Of Investments / Salary Revision |
| Exit / F&F | Employees > employee > More > Initiate Exit Process |
| Loans | Loans (Manage Loans for types) |
| TDS | Taxes and Forms > TDS Liabilities / Challans / Form 24Q (Form 138) / Form 16 (Form 130) |
| Payslip and letter templates | Settings > Customisations > PDF Templates |
| Bank payments | Settings > Payments > Direct Deposits / Bank Accounts |
| Reports | Reports (41 system reports) |
| Leave and attendance (Premium) | Settings > General > Leave & Attendance |

---

## 1. Setup and gates

- **Setup checklist dashboard** with 8 steps: Organisation, Tax Details, Pay Schedule, Statutory Components, Salary Components, Add Employees, Configure Prior Payroll, Connect Zoho Books. Run Payroll stays locked until must-have steps are done; organisation PAN is a hard gate [seen].
- **Incomplete employees** (missing DOB, father's name, etc.) are shown with a strip and kept out of pay runs [seen].
- **Prior payroll:** import earlier pay runs to start mid-year (YTD for tax) [marketing]. Prior loans can be added with loan and perquisite opening balances (Help/loans/).
- **Multiple organisations:** one Zoho login, separate orgs, separate subscriptions. Pay Groups inside one pay schedule (early access Mar 2026).
- **Contractors** module with 194C/194J TDS (Dec 2025).

## 2. Pay schedule

- Work-week day chips; salary calculation = actual days in month or fixed working days; pay date = last working day or day N; a holiday payday moves to the previous working day; first payroll month and pay date. **Cannot be edited after the first pay run** [seen].
- Frequencies listed [marketing]: weekly, bi-weekly, semi-monthly, monthly, quarterly. The People LOP sync works only for monthly.

## 3. Salary components and templates

- **Types:** Earnings, Corrections, Benefits (pre-tax, e.g. NPS, VPF), Deductions (post-tax), Reimbursements [seen]. Benefits can be employee or employer contribution, flat or % of Basic + DA, with an end date; Zoho does not remit them to vendors. Source: Help/employees/other-actions.html
- **Seeded earnings:** Basic, HRA, Conveyance, Children Education, Transport, Travelling, Fixed Allowance, Overtime, Gratuity, Bonus, Commission, Leave Encashment, Notice Pay, Hold Salary [seen].
- **Per-component flags:** fixed or variable; flat, % of CTC or % of Basic; part of structure; taxable; pro-rata on working days; consider for EPF (always / only if PF wage < ceiling); consider for ESI; show in payslip. After use only name and amount can change; amount changes apply to new employees only [seen].
- **Formula components** (Professional+; formula in one-time/off-cycle Jun 2025, resettlement Oct 2025). **Basic calculated from gross** (Oct 2025). Variable pay as % of CTC (Apr 2025). Scheduled earnings recurring quarterly / half-yearly / annual / biennial (Nov 2025, Jan 2026).
- **Salary templates:** Fixed Allowance is the balancing line (Monthly CTC − all other components) [seen].
- **Labour Code 50% wage rule:** EPF help says "Wages must be at least 50% of total remuneration"; each component's "wages" treatment drives EPF and ESI. Source: Help/settings/set-statutory-components.html

## 4. Pay runs

Source: Help/pay-runs/

- **Types:** Regular; Off-cycle (stipends, corrections; same actions as regular); One-time payout (bonus, incentives; Bonus component can produce a Bonus Letter); Final settlement; **Resettlement** (dues found after an F&F is done). Off-cycle, one-time and salary hold are Professional+.
- **Flow:** create → review summary (payroll cost, payday, net pay) → inputs per employee (LOP, one-time earnings and deductions; CSV import) → Taxes & Deductions tab and per-employee TDS sheet → Submit for approval or Submit and Approve (admin Final Approve on behalf) → post journal to Zoho Books → Record Payment on/after payday or Initiate Payment for direct deposit.
- **Actions:** skip employee, comments, withhold salary (release later), edit earnings, Add LOP (current month), Adjust LOP for previous months (max 3 months back, within the fiscal year), new joinee arrears ("pay as arrears" into first regular run).
- **Outputs:** download all payslips and all TDS worksheets (async, More > Show Downloads); TDS worksheet report; **bank advice** with filters (location, department, designation, reporting tag), format, file type, password.
- **Reject and recall** only if no payment is recorded; the Books journal is reversed. A pay run with associated challans must have the challan deleted first.
- **Negative net pay** needs employee consent before approval (Feb 2026).
- **Selective payment:** employees with the same payment mode in one batch.
- Document links expire if the pay run changes.

## 5. LOP and attendance inputs

- LOP added in the pay run, imported, or synced from Zoho People (push or "Fetch data"); see `attendance-deep-zoho.md` section 15.
- EPF has LOP options (pro-rate restricted PF wage; consider all components if PF wage drops below ceiling after LOP) [seen].
- Premium plan includes Payroll's own leave and attendance (custom leave types, check-in/out, regularisation, overtime, LOP and encashment calculation) (pricing comparison).
- Preferences: attendance cycle per pay schedule, payroll report day 1-7 days after cycle end, include leave encashment in pay run [seen].

## 6. Arrears and salary revisions

- **Revision:** Employee > Salary Details > Revise Salary. Only after the employee has one completed pay run. Raise by % or new CTC, or change components. Set **Effective From** and **Payout Month**. Source: Help/employees/other-actions.html
- **Arrears auto-calculated:** effective May, payout July → old salary in May and June, difference paid as arrears in July. No separate arrear component needed. Source: KB/employer/approvals/arrear-component.html
- Bulk revisions; approval required before it applies (Simple / Multi-level / Custom, Professional+); revision letters after the payout month's pay run (Standard+). Import of past revision history (early access Mar 2026).
- Not documented: PF/ESI/tax treatment details of arrears.

## 7. Statutory: EPF, ESI, PT, LWF, Bonus

Source: Help/settings/set-statutory-components.html and [seen]

- **EPF:**
  - Mandatory below ₹25,000 a month (was ₹15,000; **effective 17 Sep 2026**, migration tool, payrolls from Oct 2026 use it; whats-new Sep 2026). Some Zoho KB pages still say ₹15,000.
  - 12% employee and 12% employer of PF wage; employer split 3.67% EPF + 8.33% EPS; admin 0.50%, EDLI 0.5% (max ₹75), inspection 0.01% (total 1.01%).
  - Employer rate: 12% of actual PF wage, or restricted to 12% of the ceiling.
  - Options: include employer share (and EDLI/admin) in CTC; override PF rate per employee; pro-rate PF by days worked; LOP rule; VPF; ABRY [marketing].
  - Changes after saving apply to new employees only. Deposit by the 15th.
  - **Preview EPF Calculation** modal with three sample packages and a "15 days LOP" toggle [seen].
- **ESI:** salary ≤ ₹21,000; 0.75% employee and 3.25% employer of gross; continue to end of contribution period (Apr-Sep / Oct-Mar) after crossing; not in Manipur, Sikkim, Arunachal Pradesh, Mizoram; deposit by the 15th.
- **Professional Tax:** per work-location state; slabs pre-filled and editable; cycle monthly / half-yearly / yearly; PT cannot be disabled for the org [search snippet]; effective date for revised PT (Jan 2025).
- **LWF:** salary ≤ ₹15,000; on/off per state; cycle by state.
- **Statutory bonus:** 8.33%-20% (enforced), monthly or yearly, minimum wage per state, eligibility ≥ 30 days worked and ≤ ₹21,000; cannot be disabled after a pay run; Standard+.
- **Gratuity:** an earning component and part of F&F; Zoho's sample structure accrues 4.81% of Basic; statutory rule quoted as 15 days' wages per completed year after 5 years, pay within 30 days [marketing]. No separate gratuity module or trust/insurance tracking found.
- **Filings produced:** EPF ECR, ESIC return, PT returns, LWF summary reports (all plans). Zoho does not deposit or file on your behalf.
- Per-employee EPF / ESI / LWF opt-out in the employee's statutory section.

## 8. Income tax: regimes, declarations, proofs, perquisites

- **Regimes:** old and new; employee picks on a comparison page; switch allowed until the first payroll of the financial year (admin setting can allow switching). Source: Help/poi.html
- **Declarations:** windows locked by default; admin releases org-wide or per employee, or fills on behalf. Sections use new Act numbers with old in brackets ("Section 123 (Earlier: 80C)"). Toggles for rented house, home loan, let-out property; other income; previous employment [seen].
- **Proof of investment:** enable with a lock date (Zoho suggests opening in December); **POI processing month** from which approved amounts drive TDS; reviewer enters approved amount per line (partial); rejection needs a reason; "Consider for IT" applies it; VPF/NSC counted without proof; changes to declarations after approval are ignored; automated email on release (not editable). Employee-level reminders (early access Jul 2025).
- **One-time payment tax:** employee can choose how tax on one-time pay is deducted (May 2025).
- **Perquisites:** car perquisite auto-calculated from ownership, maintenance, engine (≤ or > 1600 cc) and driver. Monthly values from 1 Apr 2026 (old in brackets): employer car ≤1600 cc with driver ₹8,000 (₹2,700), without ₹5,000 (₹1,800); >1600 cc ₹10,000 (₹3,300) / ₹7,000 (₹2,400); employee-owned ₹5,000 (₹1,500) / ₹2,000 (₹600), >1600 cc ₹6,000 (₹1,800) / ₹3,000 (₹900). Override goes to payslip as a correction. Loan perquisites at a set rate (SBI rate). **Form 12BA** as page 3 of Form 16 (May 2025).
- Transport allowance exemption for differently abled (Jan 2025); full exemption option for certain regions (Mar 2025).

## 9. TDS liabilities, challans, Form 24Q (Form 138)

Source: Help/taxes-and-forms/challans.html, Help/taxes-and-forms/form-24q.html

- Enable the module (unlocks TDS Liabilities, Challans, Form 24Q). Liabilities can be imported (CSV/TSV/XLS).
- **Challan:** paid amount, interest (late deduction/payment), penalty (late filing), challan number, BSR code, date. One challan can cover several months. Associate to employees (partial allowed); Unassociated / Associated tabs; View Split Up; edit and delete.
- **Form 24Q:** per quarter; prerequisites: correct PAN and TAN, quarter's pay runs processed, challans associated. Generates the **text file**; user downloads CSI from the Income Tax portal, validates with the NSDL/Protean **FVU** tool (Java), uploads .fvu with e-verify. Due last day of the month after the quarter; Q4 by 31 May.
- Not documented: correction returns, Annexure II detail.

## 10. Form 16 (Form 130)

- Steps: upload **Part A** from TRACES (text → PDF via TRACES utility, zipped; **max 500 employees per batch, 25 MB**) → generate consolidated Part A + B → **digitally sign** with Zoho's Windows Form 16 Signer and a USB DSC (about 5 minutes per 100) or another tool; Zoho Sign not allowed → publish to portal / email. Placeholder PDF named by PAN when Part A is missing for nil-TDS staff. Separate flow for terminated employees. Sources: Help/taxes-and-forms/form-16.html (snippet), Help/taxes-and-forms/signer.html (snippet).
- Tax deductor must be set first and cannot change after generation [seen].
- Name change: Form 16 for FY 2025-26 keeps its name; Form 130 from tax year 2026-27 [marketing FAQ]. Form 130 needs Standard+.

## 11. Reimbursements and FBP

- **Reimbursement components** (fuel, driver, vehicle maintenance, telephone, LTA, EV charging (early access Jul 2026)) with monthly amount [seen].
- **Unclaimed handling:** carry forward and encash at year end, or encash monthly; quarterly encash (May 2025). Unclaimed amounts become taxable.
- **Claims:** employee submits with bills in the portal (can withdraw before approval); admin can "Save & Approve"; approved claims are paid in the next pay run; monthly cut-off day for bill submission with release/lock emails; YTD ledger per employee (Paid, Approved & Unpaid, Pending, Unclaimed) [seen]. Zoho Expense can feed approved claims.
- **FBP:** mark a reimbursement as an FBP component; admin opens an FBP declaration window; employee allocates part of CTC within limits; claims under FBP only after admin enables the period.

## 12. Loans and salary advances

Source: Help/loans/

- Loan types with a perquisite rate. Per-loan exemption tick for medical loans or loans under ₹2,00,000 (₹20,000 before 1 Apr 2026).
- Record loan: amount, disbursement date, repayment start, instalment, paid-through account (Books). Zoho does not pay out the loan.
- **Pause instalment** (now or from a month, optional resume month, reason). Record manual repayment (deletable only before that month's payroll). Delete only if not in recent pay runs.
- Prior loans with opening balances. Employee portal shows loans; **loan requests from the portal** (early access Jan 2026).
- No multi-level approval for loans. Loan reports: outstanding, perquisite, projection, summary [seen].

## 13. Exits and full and final settlement

Source: Help/employees/employee-exits.html

- Initiate exit: LWD, reason, personal email (gets settlement payslip, TDS sheet, Form 16), notes. Collect POI first.
- Pay F&F separately (final settlement pay run) or "as per pay schedule". Final settlement inputs: payable days, LOP days, extra earnings, deductions, **Notice Pay** switch (payout or Notice Pay Deduction recovery), mark net as Payable or Receivable, slip notes. Submit / approve / Record Payment, optional payslip email.
- Components used: leave encashment, gratuity, notice pay, withheld salary, hold salary [seen].
- **Bulk exits** by import or manual with pay-as-per-schedule.
- **Revert exit** only before the settlement is processed; after that, use **Rehire**.
- **Resettlement pay run** for later dues (formula components, custom payslip).
- Draft F&F payslip preview with a watermark (Jul 2026).
- People sync: set Resigned/Terminated + exit date in People; synced daily or Instant Sync.
- Not documented: auto leave-encashment calculation inside F&F (Premium has "leave encashment calculation"), gratuity eligibility check, loan auto-recovery, 2-working-day Code on Wages deadline tracking (only mentioned in an academy article).

## 14. Payslips, letters and documents

- Payslip templates: Elegant, Standard, Mini, Simple, Lite, Simple Spreadsheet, Professional; Final Settlement payslip; custom logo, header/footer, fields; signature image (Jul 2026); benefits contribution summary on payslip (Feb 2025) [seen, whats-new].
- Letters: Salary Certificate, Salary Revision Letter, Bonus Letter.
- Delivery: email, portal, mobile app, **WhatsApp** (Business integration Feb 2025, payroll bot Jan 2026), password-protected files.
- Documents module (org and employee tabs; 1 GB per 100 employees seen).

## 15. Bank payments

- Modes: direct deposit, bank transfer (download bank advice), cheque, cash [seen].
- Direct deposit / bank integrations: ICICI (Standard+), HSBC, Axis (early access Jul 2026); **Zoho Payments payouts from any bank** (₹3 per employee per run + GST, early access Oct 2025) [seen, whats-new].
- [review] Capterra: "supports only a handful of banks".

## 16. Approvals, roles and controls

- Pay runs and salary revisions: **Simple** (anyone with approve right), **Multi-level** (all levels), **Custom** (criteria rules). Professional+ for pay-run and revision approval; advanced approvals Premium [seen, pricing].
- Reimbursements and POI: line-level approve/reject; "Reimbursements and POI Reviewer" role.
- Roles matrix separates View/Create/Edit/**Approve**/**Pay** on pay runs, Record Disbursement on loans, access to protected data, report Export/Schedule/Share [seen]. Custom roles Standard+.
- Record locking, validation rules, custom functions, webhooks, schedulers (Premium); daily limits 1,000 functions, 1,000 webhooks, 500 email alerts [seen].
- Activity log with "Show Versions"; Audit Trail report (Feb 2025); MFA; India data centre.

## 17. Reports

- 41 system reports [seen]: payroll summary, salary register, salary statement, pay summary, liability summary, leave encashment, LOP, variable pay, scheduled earning; EPF summary, **EPF ECR**, ESI summary/monthly, PT summary / employee-wise / annual, LWF; compensation, reimbursements, perquisites, F&F, salary revisions, revision history, salary withhold; FBP, declarations, POI; deductions/benefits/donations; TDS deduction, Form 24Q; loans; payroll journal; activity logs.
- Custom columns, schedule, export (password-protected PDF/XLS/XLSX); Zoho Analytics for more.

## 18. Employee portal and mobile

- Payslips, TDS sheets, Form 16/130, IT declaration with regime compare, POI, reimbursement claims, FBP, loans, documents, broadcasts, contact admin; attendance and leave (Premium); Ask Zia in portal (early access Jan 2026) [marketing, whats-new]. Mobile app on Android/iOS. [review] mobile weaker than desktop.

## 19. Integrations and pricing

- Zoho Books (journals, separate employer/employee benefit accounts Aug 2026), People, Expense, Analytics, Practice (accountants), SalesIQ, WhatsApp, ICICI/HSBC/Axis, APIs and webhooks.
- **Pricing (excl. GST, annual billing)** [marketing]: Free ₹0 up to 10 employees (email support); Standard ₹1,000/mo for 25 (+₹40 each); Professional ₹3,000/mo for 50 (+₹60); Premium ₹4,000/mo for 50 (+₹80). 14-day Premium trial. Per organisation.
- Free plan includes core payroll, EPF/ESI/PT/LWF, ECR, ESIC and PT returns, F&F, LOP, prior payroll, payslips. Form 16/24Q, challans, statutory bonus, templates, loans need Standard. Off-cycle, bonus runs, salary hold, formulas, approvals need Professional. Leave/attendance and advanced automation need Premium.

## 20. 2025-2026 additions (from whats-new)

- 2025: audit trail, superannuation, WhatsApp (Feb); full exemption option (Mar); % of CTC variable pay (Apr); Form 12BA in Form 16, reimbursement carry/encash, one-time tax choice (May); formula in one-time/off-cycle (Jun); customisable resettlement payslip, IT/POI per-employee emails (Jul); gross-based Basic, Zoho Payments payouts, formula in resettlement (Oct); recurring scheduled earnings (Nov); contractors, multi-level reporting tags (Dec).
- 2026: Zoho Practice, portal loan requests, WhatsApp payslip bot, portal Zia (Jan); negative net pay consent (Feb); Pay Groups, past revision import (Mar); Axis direct deposit, signature on payslip, EV reimbursement, draft F&F payslips (Jul); separate benefit journal accounts (Aug); **EPF ceiling ₹25,000 with migration tool** (Sep).

---

## Strengths

- Very low price with a real free tier (10 employees) that still includes EPF/ESI/PT/LWF, ECR and F&F.
- Fast compliance updates in 2026: EPF ceiling migration tool, new Income Tax Act section names and form numbers, new perquisite values.
- Clean pay-run flow with approval choices, separate Approve and Pay rights, reject/recall with journal reversal, negative-net-pay consent.
- Automatic arrears from effective/payout months; LOP reversal up to 3 months; resettlement runs.
- Good TDS tooling: liabilities, multi-month challans with employee association, 24Q text file, Form 16 bulk signing with DSC.
- Employee self-service: regime comparison, POI with partial approval, reimbursement ledger, WhatsApp payslips.
- Tight Zoho Books link (journals, loan accounts).

## Weaknesses and complaints

- Zoho does not deposit or file anything (TDS, PF, ESI); you still use the government portals and FVU.
- Form 16 signing needs a Windows tool and a USB DSC; Zoho Sign not allowed.
- Pay schedule locked after the first run; LOP back-adjust only 3 months; People LOP sync only for monthly schedules and one-way, and once People is integrated the Payroll leave module cannot be turned on.
- Many items are "early access" (Axis bank, Zoho Payments payouts, pay groups, portal loans, Zia).
- Gratuity is only a component, with no eligibility tracking or provision report found.
- Loans: no approval workflow; no auto recovery in F&F documented.
- [review] customisation of unusual structures needs technical help; no batch payroll; few banks; weak mobile; slow support; no 24x7 phone; limited third-party integrations.

---

## Things Zoho does that a small/mid Indian company would care about

1. **Free up to 10 employees, then ₹1,000-₹4,000 a month**, with EPF/ESI/PT/LWF and ECR in every plan.
2. **Setup checklist that blocks payroll until PAN, tax and statutory details are filled**, so mistakes are caught before the first run.
3. **PT and LWF slabs pre-filled from the work-location state**, editable, for multi-state teams.
4. **EPF options small firms actually use:** restrict to ceiling, include employer share in CTC, per-employee PF rate, VPF, with a live preview including LOP. Already updated to the ₹25,000 ceiling.
5. **Fixed Allowance as the balancing line** so CTC always adds up, plus salary templates.
6. **Automatic arrears** from an effective month and a payout month after appraisals, with revision letters.
7. **New joinee arrears** for people who join after the cut-off.
8. **Old vs new regime comparison**, declaration and POI windows with partial approval and a processing month, plus WhatsApp/portal delivery.
9. **Car and loan perquisites** calculated with 2026 values, and Form 12BA in Form 16.
10. **TDS challans and 24Q text file** ready for FVU, and **bulk Form 16 signing** with a DSC.
11. **F&F run** with notice pay payout or recovery, leave encashment, gratuity, hold salary, a settlement payslip, and a resettlement run for late dues.
12. **Loans and salary advances** with EMI deduction, pause, manual repayment and perquisite exemption.
13. **Reimbursements and FBP** with monthly cut-off, YTD ledger and year-end encashment of unclaimed amounts.
14. **Bank advice file and direct deposit** (ICICI, HSBC, Axis, or Zoho Payments from any bank).
15. **Approve and Pay as separate rights**, multi-level approvals, reject/recall, and an activity log with versions.
16. **Zoho Books journals** posted from each pay run, and LOP pulled from Zoho People.
