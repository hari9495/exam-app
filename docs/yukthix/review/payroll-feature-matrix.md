# Payroll feature matrix: YukthiX vs Keka, greytHR, Zoho Payroll, Darwinbox, RazorpayX Payroll (14 Dec 2026)

Inputs: [functional-review-03-payroll.md](functional-review-03-payroll.md), [payroll-research-2026-12.md](../reference/competitor-notes/payroll-research-2026-12.md).

## How to read this
- **YukthiX column**: each row was checked in the code on branch `test/yukthix-main`, read-only. `api/` = `apps/api/src/`, `web/` = `apps/web/app/yx/(app)/payroll/`. **Yes** = built and wired. **Partial** = built with a known gap. **No** = not built.
- **Competitor columns**: taken only from official help centres and docs. Marketing pages, blogs and review sites were not used. No sign-ups, logins or forms. **?** means the public help says nothing about it. It does **not** mean the product lacks the feature.
- **How good the evidence is, by competitor**
  - **Keka:** help.keka.com articles returned HTTP 403, and its `/admin/` pages ask for a sign-in. Keka cells come from the help-centre text shown in search results (site:help.keka.com), not from articles we opened.
  - **greytHR:** cells come from `greythr.com/help-admin` and `help-ess`. Rows 2, 8 and 21 cite greytHR's own support knowledge base (greythr.freshdesk.com).
  - **Zoho:** all help and knowledge-base pages opened without problems.
  - **Darwinbox:** the help site (askdarwin.darwinbox.com) needs a sign-in. The only public evidence is the API reference (api-docs.darwinbox.com), which proves a feature exists but not how it works. That is why so many Darwinbox cells are ? or Partial.
  - **RazorpayX:** cells come from razorpay.com/docs/payroll. Rows 52 and 53 use RazorpayX banking docs.
- **Forms 130 / 138 (Income-tax Act 2025):** where a competitor's help mentions only Form 16 or 24Q, the cell is Partial. Form 138 has been due since Q1 of tax year 2026-27. Form 130 is first due by 15 Jun 2027.

## Matrix (60 rows)

### A. Salary structure
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 1 | CTC salary templates | **Yes**: `api/payroll/structures.service.ts:170` (salaryTemplate per entity, versions); `web/templates` | [Yes][k1] | [Partial][g1] (no template-setup article) | [Yes][z1] | [Yes][d] | [Yes][r1] |
| 2 | Formula-based components | **Yes**: `api/payroll/payroll-5b.controller.ts` `POST formulas/check`; formula variables in `api/payroll/structure.ts:211` | [Yes][k2] | [Yes][g2] | [Yes][z2] | [Partial][d] | [Yes][r1] |
| 3 | Custom earning / deduction components | **Yes**: `payroll-5b.controller.ts` `components`, `components/starter`; `web/components` | [Yes][k3] | [Partial][g3] | [Yes][z2] | [Yes][d] | [Yes][r3] |
| 4 | Effective-dated salary revisions | **Yes**: `payroll-5b.controller.ts:275` `employees/:id/compensation-changes` + `:281` revision letter; setting `payroll.mid_period.revision` (`api/org-structure/settings-registry.ts`) | [Yes][k4] | [Yes][g1] | [Yes][z4] | [Partial][d] | [Yes][r4] |
| 5 | Automatic arrears | **Yes**: `api/payroll/arrears.service.ts`, `arrears-jobs.ts`, arrears worksheets (`payroll-5g.controller.ts`); setting `payroll.arrears.auto_draft`; `web/arrears` | [Yes][k5] | [Yes][g5] | [Yes][z2] | [Partial][d] | [Yes][r5] |
| 6 | Pay bands / grades tied to salary | **Partial**: grade ranges and compa-ratio exist for pay review only (`api/performance/comp.service.ts:34`, `comp-rules.ts`), not linked to payroll templates | [Partial][k6] | ? | ? | [Partial][d] | ? |
| 7 | Labour-code 50% wage rule (add-back) | **Yes**: computed in every run, `api/payroll/calc.ts:218-228` (`codeWage`, add-back feeds PF/ESI/gratuity/bonus); rule `IN.WAGES-CODE` in `api/statutory/packs/in.json` | [Partial][k7] (guide only) | [Partial][g7] (help says not auto-enforced) | [Partial][z7] (wage flag per component) | ? | ? |

### B. Pay run
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 8 | Attendance / LOP into the run | **Yes**: `payroll-5c.controller.ts:200-206` `lop-inputs/:month`; `runs/:id/input-sources`; `web/inputs` | [Yes][k8] | [Yes][g2] | [Yes][z8] | [Yes][d] | [Yes][r5] |
| 9 | LOP reversal (past months) | **Yes**: `api/payroll/payroll.controller.ts:148` `corrections/lop-reversal` | [Yes][k9] | [Partial][g9] | [Yes][z9] | [Partial][d] | [Partial][r9] |
| 10 | Overtime pay | **Yes**: `api/payroll/calc.ts:200-208` (normal / week-off / holiday multipliers on the ordinary rate) | [Yes][k10] | [Partial][g10] | [Yes][z2] | [Partial][d] | [Yes][r10] |
| 11 | One-time inputs, bulk upload | **Yes**: `payroll-5c.controller.ts` `one-time-pays`, `one-time-pays/bulk`; setting `payroll.one_time_review_above` | [Yes][k11] | [Yes][g11] | [Yes][z9] | [Yes][d] | [Yes][r11] |
| 12 | Pre-run validation | **Yes**: `api/payroll/runs.service.ts:587` `readiness()`, `:633` `waive()` with reason, `notReadyPeople()` | ? | [Partial][g12] | [Partial][z12] | ? | [Partial][r12] |
| 13 | Variance vs last month | **Yes**: `payroll-5c.controller.ts:163-169` `runs/:id/variances` + acknowledge; setting `payroll.variance_threshold_pct` | [Partial][k13] | [Yes][g13] | [Yes][z13] | ? | ? |
| 14 | Maker-checker approval | **Yes**: `runs.service.ts:1341` `submit()`, `:1413` `decide()`; setting `payroll.settings.second_person` | [Yes][k14] | ? | [Yes][z9] | ? | [Yes][r14] (Elite plan and up) |
| 15 | Payroll lock / reopen | **Yes**: `api/payroll/periods.service.ts` (pay periods and the lock service); `payroll.controller.ts:82-95` reopen requests | [Yes][k14] | [Yes][g15] | [Yes][z15] | ? | [Yes][r5] |
| 16 | Salary hold and release | **Yes**: `payroll-5c.controller.ts` `holds`, `:263` `holds/:id/release` | [Yes][k16] | [Yes][g16] | [Yes][z16] | [Partial][d] | [Yes][r5] |
| 17 | Off-cycle runs | **Yes**: `runs.service.ts:61` kinds bonus / arrears / correction / payment; `payroll-5c.controller.ts:119` `corrections/:cid/offcycle` | [Yes][k17] | [Yes][g11] | [Yes][z9] | [Partial][d] | [Partial][r5] |
| 18 | Weekly / fortnightly pay | **Yes**: `api/payroll/frequency.ts:18` `subPeriods()`, used in `runs.service.ts:170` | [Partial][k18] (US only) | ? | ? | ? | ? |
| 19 | Joiner / leaver proration | **Yes**: `calc.ts:178` proration; settings `payroll.mid_period.join`, `.exit`, `.cutoff_day` | [Yes][k19] | ? | [Yes][z2] | ? | [Partial][r4] |

### C. Statutory
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 20 | PF + ECR file | **Yes**: PF in `calc.ts`; `api/statutory/filing-files.ts:38` `ecrFile()`; ₹25,000 ceiling effective-dated (`pf-ceiling.spec.ts`) | [Yes][k20] | [Yes][g20] | [Partial][z7] (no ECR doc) | [Partial][d] | [Yes][r20] |
| 21 | VPF | **Yes**: `calc.ts:277` (VPF % of PF wage); `api/payroll/dto-5b.ts:384` `vpfPercent`. *Review 03 item B1 says VPF is missing; the code has it.* | [Yes][k21] | [Yes][g21] | [Yes][z21] | [Yes][d] | ? |
| 22 | ESI + contribution file | **Yes**: `calc.ts:287` (contribution-period cover); file kind `esi` in `api/payroll/statutory-filings.service.ts:32` | [Yes][k22] | [Yes][g20] | [Partial][z7] (no return doc) | [Partial][d] | [Yes][r22] |
| 23 | Professional tax, state-wise | **Partial**: 21 states/UTs in `api/statutory/packs/in.json` (`IN.PT`, includes WB from Oct 2026 and Odisha repeal); `filing-files.ts:90` `ptFile()`. Not seeded: Kerala, Bihar, Jharkhand, Punjab dev. tax, Goa and 6 more (review A2) | [Yes][k23] | [Yes][g23] | [Yes][z23] | [Partial][d] | [Yes][r23] |
| 24 | Labour welfare fund | **Partial**: 11 states in `in.json` `IN.LWF`; `filing-files.ts:106` `lwfFile()`. Missing: Haryana, Goa, MP, Chhattisgarh, Kerala (review A3) | [Yes][k24] | [Partial][g24] | [Yes][z24] | [Partial][d] | [Partial][r22] |
| 25 | TDS, new regime | **Yes**: `api/payroll/tax.ts:35` regime `'new' \| 'old'`; `IN.TDS` in `in.json` (s.392, marginal relief) | [Yes][k25] | [Yes][g25] | [Yes][z25] | ? | [Yes][r25] |
| 26 | Old regime + employee choice | **Yes**: `api/payroll/tax.controller.ts` `me/regime-request`, `me/regime-compare` | [Yes][k26] | [Yes][g26] | [Yes][z26] | ? | [Yes][r25] |
| 27 | IT declarations | **Yes**: `tax.controller.ts` `me/declarations`, `windows`; `web/tax-declare` | [Yes][k27] | [Yes][g26] | [Yes][z26] | [Yes][d] | [Yes][r27] |
| 28 | Proof upload and verification | **Yes**: `tax.controller.ts` `proofs`, `me/proofs/...`; `web/proofs` | [Yes][k28] | [Yes][g28] | [Yes][z28] | ? | [Yes][r28] |
| 29 | Previous-employer income | **Yes**: `tax.controller.ts` `form12b`, `me/form12b`; `api/payroll/tax.service.ts:92` | [Yes][k29] | [Yes][g25] | [Partial][z29] | [Yes][d] | [Yes][r29] |
| 30 | Form 16 / **Form 130** | **Yes**: `api/payroll/documents.service.ts:33-56` (form16 + form130, DSC signed); `statutory.controller.ts` `form130/batch`; `api/payroll/form16-link.ts` | [Partial][k30] (Form 16 only) | [Partial][g30] (Form 16 only) | [Partial][z30] (Form 16 only) | [Partial][d] (Form 16 only) | [Partial][r25] (Form 16 only) |
| 31 | Form 24Q / **Form 138** | **Yes**: `statutory-filings.service.ts:1289` (24Q for old periods, 138 for TY 2026-27); `api/statutory/etds.ts`, `fvu.ts` | [Partial][k31] (24Q only) | [Yes][g31] (names Form 138) | [Partial][z31] (24Q only) | ? | [Partial][r12] (24Q only) |
| 32 | Gratuity | **Yes**: `gratuity` / `gratuityDue` in `api/statutory/evaluator.ts`, used in `fnf.service.ts:11`; fixed-term 1 year; liability in `api/payroll/actuarial.service.ts` | [Yes][k32] | [Partial][g7] | [Partial][z2] | [Partial][d] | [Partial][r32] |
| 33 | Statutory bonus (Code on Wages) | **Yes**: `api/payroll/bonus.service.ts`, `bonus-form-c.ts`; settings `payroll.bonus.*` (eligibility wage, ceiling, set-on/set-off years) | [Yes][k33] | [Partial][g20] (Form C report) | [Yes][z33] | ? | ? |
| 34 | Minimum wage check | **Partial**: check in `calc.ts` (`minWage`), but tables only for Karnataka and Tamil Nadu (`api/statutory/packs/in-min-wages.json`) (review A1) | ? | [Partial][g7] (registers, no check) | [Partial][z7] (bonus only) | ? | ? |
| 35 | Statutory registers | **Yes**: `api/payroll/statutory-registers.service.ts`; `IN.REGISTERS` in `packs/in-filing.json`; `web/registers` | ? | [Yes][g20] | ? | [Partial][d] | [Partial][r35] |
| 36 | Perquisite valuation | **Yes**: `api/payroll/dto-5e.ts:252` car / accommodation / loan / ESOP; `tax.controller.ts` `perquisites` | [Partial][k36] | [Partial][g25] | [Partial][z36] | [Partial][d] | [Yes][r36] |

### D. Full and final settlement
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 37 | F&F settlement in payroll | **Yes**: `api/payroll/fnf.service.ts` (off-cycle F&F run, 2-working-day deadline, held lines, nominee payout); `web/fnf` | [Yes][k37] | [Yes][g37] | [Yes][z37] | [Partial][d] | [Yes][r32] |
| 38 | Leave encashment | **Yes**: `fnf.service.ts` (header lines 27-31); setting `payroll.leave_encashment_basis` | [Yes][k37] | [Partial][g37] | [Partial][z2] | [Yes][d] | [Yes][r32] |
| 39 | Notice pay recovery / payout | **Yes**: `fnf.service.ts` (notice pay or buy-out recovered); setting `payroll.notice_shortfall` | [Partial][k39] | [Partial][g37] | [Yes][z37] | ? | ? |

### E. Loans and advances
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 40 | Loans with EMI schedule | **Yes**: `payroll-5c.controller.ts` `loans`, `:289` repayments, `:294` schedule changes; `api/payroll/loan-rules.ts` | [Yes][k40] | [Yes][g40] | [Yes][z40] | [Partial][d] | [Yes][r40] |
| 41 | Salary advance | **Yes**: `loan-rules.ts:23` kind `advance`; earned-wage access in `api/payroll/ewa.service.ts` | [Partial][k41] | [Partial][g41] (third-party apps) | [Yes][z41] | [Partial][d] | [Yes][r41] |
| 42 | Loan perquisite for tax | **Yes**: `payroll-5c.controller.ts:301` `loans/:id/perquisite`; `IN.PERQ-LOAN` in `packs/in-tax.json` | [Yes][k42] | [Partial][g40] | [Yes][z42] | ? | [Yes][r40] |

### F. Reimbursements and flexi benefits
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 43 | Reimbursement claims with bills, paid in payroll | **Yes**: `api/expenses/claims.service.ts:1154` (approved claims go into the next month's one-time pay) | [Yes][k43] | [Yes][g43] | [Yes][z43] | [Partial][d] | [Yes][r43] |
| 44 | Flexible benefit plan | **Yes**: `api/payroll/flex.ts`, `flex.controller.ts`; `web/flexible-benefits` | [Yes][k44] | [Yes][g44] | [Yes][z44] | [Yes][d] | [Yes][r44] |

### G. Payslips
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 45 | Payslip PDF | **Yes**: `api/payroll/payslip-pdf.ts`; `payroll-5d.controller.ts:156` `me/payslips/:id/pdf` (watermarked, hashed) | [Yes][k45] | [Yes][g45] | [Yes][z45] | [Yes][d] | [Yes][r45] |
| 46 | Email payslips | **Yes** (a secure link by email, not an attachment): `api/payroll/payslips.service.ts:113` setting `payroll.payslip_email`; `payroll-5d.controller.ts:171` single-use link | [Yes][k46] | [Partial][g46] | [Yes][z46] | ? | [Partial][r45] |
| 47 | Password-protected payslip | **Partial**: AES-256 password support in `payslip-pdf.ts:84`, but neither caller passes a password (`payslips.service.ts:352`, `:359`) | [Yes][k47] | [Yes][g46] | ? | ? | ? |
| 48 | Payslip queries | **Yes**: `payroll-5d.controller.ts:178` `me/payslips/:id/queries`, `queries`; `web/payslip-queries` | [Partial][k48] (general helpdesk) | [Yes][g48] | ? | [Partial][d] | ? |

### H. Payouts
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 49 | Bank transfer file | **Yes**: `api/payroll/payout.service.ts` `writeBankFile`; layouts in `api/statutory/packs/in-bank-formats.json` (generic NEFT/RTGS); second-person release; payment-result upload and retry (`payroll-5d.controller.ts:41-88`) | [Yes][k49] | [Yes][g49] | [Yes][z49] | ? | ? (pays directly, no file) |
| 50 | Direct salary payout via bank API | **No**: `payout.service.ts` writes files and takes uploaded results only (review B2; PLT-54 pending) | [Partial][k50] (beta) | [Partial][g50] (HSBC only) | [Yes][z50] (ICICI, YES, HSBC, Axis) | ? | [Yes][r50] |
| 51 | Pay statutory challans from the product | **No**: `statutory-filings.service.ts:389-397` prepares and tracks TDS challans; nothing is paid | ? | ? | ? ([records only][z51]) | ? | [Yes][r22] (TDS, PF, ESI, PT) |

### I. Accounting
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 52 | Tally | **Yes**: `api/payroll/ledger.service.ts:359` Tally XML voucher file | [Partial][k52] (title only) | [Yes][g52] (Tally API) | ? | ? | [Partial][r52] (bank statement only) |
| 53 | Zoho Books | **Partial**: `ledger.service.ts:371` CSV import file; no API sync | [Yes][k53] | [Yes][g53] | [Yes][z53] | ? | [Partial][r53] |
| 54 | Other ERP journals | **Yes**: `ledger.service.ts:343` formats `csv`, `sap`, `oracle`, with cost centres; setting `payroll.journal.format` | [Yes][k54] (QuickBooks, SAP GL) | [Partial][g54] (SFTP file) | ? | ? | ? |

### J. Self-service, scale, controls, AI, mobile
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 55 | ESS tax worksheet + regime comparison | **Yes**: `tax.controller.ts` `me/tax-sheet`, `me/regime-compare`, `me/workspace` | [Partial][k55] (no comparison) | [Yes][g26] | [Yes][z26] | ? | [Yes][r27] |
| 56 | Multiple legal entities | **Yes**: `legalEntityId` on templates, groups and runs (`structures.service.ts:170`); `payroll-5b.controller.ts` `setup/entities`; `pay-access.ts` `entitiesFor` | [Yes][k56] | [Partial][g56] | ? | [Yes][d] | ? |
| 57 | Payroll reports | **Yes**: `api/payroll/payroll-reports.controller.ts`, `reports.service.ts`; `web/reports` | [Yes][k13] | [Yes][g57] | [Partial][z57] | [Yes][d] | [Yes][r57] |
| 58 | Audit trail | **Yes**: `api/payroll/audit.service.ts`, `audit-chain.ts` (hash chain with `audit/chain/verify`); `web/audit` | [Partial][k58] | [Yes][g12] | [Yes][z58] | ? | [Yes][r57] |
| 59 | AI / chat for payroll | **No**: the copilot's tools are leave, attendance, approvals, policies and help only (`api/copilot/copilot-tools.ts:16-22`) | [Partial][k59] | [Partial][g59] (NAVOS) | ? | ? | ? |
| 60 | Mobile payslips | **Partial**: installable web app (`apps/web/app/manifest.ts`) with push (`apps/web/public/yx-sw.js`); no native app | [Yes][k60] | [Yes][g60] | [Yes][z60] | ? | ? ([WhatsApp/Slack][r60]) |

**YukthiX tally:** 50 Yes, 7 Partial, 3 No.

## Gaps we must close
| Priority | Gap (row) | Why |
|---|---|---|
| High | Minimum wage tables for every state (34) | Paying below the state minimum is illegal, and today only Karnataka and Tamil Nadu are checked |
| High | PT for the 11 unseeded states, plus the Punjab development tax (23) | Wrong or missing deductions for any customer with staff in those states |
| High | LWF for Haryana, Goa, MP, Chhattisgarh and Kerala; check the Low-confidence rows (24) | A statutory deduction that Keka and Zoho both document |
| High | Direct salary payout through a bank or partner API (50) | Zoho (4 banks) and RazorpayX have it; the bank-file round trip is the top greytHR complaint |
| Medium | Pay statutory challans from the product (51) | RazorpayX's main selling point; we only prepare and track |
| Medium | Wire the payslip password (47) | The renderer already supports it; Keka and greytHR document it. Small fix |
| Medium | Native mobile app, or a stronger installable app (60) | Keka, greytHR and Zoho all document payslips in a mobile app |
| Medium | Payroll answers in Ask YukthiX (59) | Keka and greytHR (NAVOS) are shipping AI; ours has no pay tools |
| Low | Zoho Books API sync instead of a CSV file (53) | Keka, greytHR and Zoho sync directly |
| Low | Link pay bands to salary templates (6) | Only Keka documents it, and only partly; useful for checking an offer against its range |
| Low | Correct review 03 item B1 (VPF) | VPF is already built (`calc.ts:277`); the review is out of date |

## Where YukthiX leads
- **Income-tax Act 2025 forms**: Form 130 and Form 138 are built, and 24Q is kept for older periods (rows 30 and 31). Of the five help centres, only greytHR mentions Form 138, and none mentions Form 130.
- **Labour-code wage add-back computed in every run** (row 7). Keka, greytHR and Zoho offer only a guide or a flag.
- **Weekly and fortnightly pay in India** (row 18). Only Keka documents it, and only for the US.
- **Controls**:
  - files are kept unchangeable, with a second person releasing them (`exchange-files.service.ts`);
  - the audit trail is a verifiable hash chain (row 58);
  - pre-run readiness checks need a written reason to waive one (row 12);
  - variance flags must be acknowledged (row 13).
- **F&F handled as law requires**: an off-cycle run with the 2-working-day deadline. Lines that cannot be paid yet are held back with the reason, death-in-service pay goes to nominees, and notice and encashment follow company settings (rows 37 to 39).
- **More accounting formats out of the box**: Tally XML, Zoho, SAP, Oracle and CSV, with cost centres (rows 52 to 54).
- **Breadth in one module**: statutory bonus, registers, gratuity liability, VPF, loan perquisites, flexi benefits, previous-employer income and regime comparison are all built. No single competitor's public help shows all of them.

## Not checked
- Competitor ? cells could be features that sit behind a login, especially for Darwinbox and Keka.
- YukthiX rows were checked by reading the code, not by running them in the app.
- Many statutory rule packs still carry `verify:true`, waiting for the CA (review 03 items A4 and D).

<!-- Keka -->
[k1]: https://help.keka.com/hc/en-us/articles/39946778678289-Creating-and-managing-salary-structures-for-a-pay-group
[k2]: https://help.keka.com/admin/knowledge/how-to-add/change-the-formula-of-a-component-in-the-salary-structure
[k3]: https://help.keka.com/hc/en-us/articles/39946663573009-Managing-salary-components
[k4]: https://help.keka.com/hc/en-us/articles/39946562093713-How-to-revise-the-salary-of-an-employee-What-is-its-impact-on-the-calculation-of-arrears
[k5]: https://help.keka.com/hc/en-us/articles/39946569378065-How-are-arrears-calculated
[k6]: https://help.keka.com/hc/en-us/articles/39946613103633-Adding-and-modifying-Bands
[k7]: https://help.keka.com/hc/en-us/articles/41464340017937-Labour-Codes-2025-HR-Payroll-Compliance-Guide-for-Keka-Users
[k8]: https://help.keka.com/hc/en-us/articles/39946565859473-How-to-adjust-Loss-of-Pay-LOP-of-a-single-employee-or-that-of-a-group
[k9]: https://help.keka.com/hc/en-us/articles/39946653642129-How-to-reverse-previous-month-s-LOP-for-an-employee
[k10]: https://help.keka.com/admin/setting-up-payment-information-for-an-employee-in-keka
[k11]: https://help.keka.com/admin/importing-bonuses-with-payout-date-in-bulk
[k13]: https://help.keka.com/admin/using-payroll-reports-on-keka
[k14]: https://help.keka.com/hc/en-us/articles/41388353533073-Approval-Workflow-Maker-Checker-for-Payroll-Finalisation
[k16]: https://help.keka.com/hc/en-us/articles/39946688723729-How-to-release-the-salary-that-has-been-withheld
[k17]: https://help.keka.com/hc/en-us/articles/39946668015889-Introducing-Off-Cycle-Payroll
[k18]: https://help.keka.com/hc/en-us/articles/39946721050641-How-to-Setup-Payroll-in-Keka-US
[k19]: https://help.keka.com/hc/en-us/articles/39946660432401-On-what-parameters-does-Loss-of-Pay-LOP-get-impacted
[k20]: https://help.keka.com/hc/en-us/articles/39946688739345-How-to-generate-monthly-PF-ECR-report
[k21]: https://help.keka.com/hc/en-us/articles/39946546604433-How-to-override-Provident-Fund-PF-contribution
[k22]: https://help.keka.com/hc/en-us/articles/39946522070545-How-to-generate-monthly-ESIC-ECR-report
[k23]: https://help.keka.com/hc/en-us/articles/39946667222161-Managing-IT-PF-LWF-Professional-Tax-and-ESI-filing-details-for-the-pay-group
[k24]: https://help.keka.com/hc/en-us/articles/45691549490193-Managing-Kerala-IT-Act-LWF-Contribution-Settings-for-a-Pay-Group
[k25]: https://help.keka.com/hc/en-us/articles/39946625948305-Managing-Income-Tax-Regime-Choices
[k26]: https://help.keka.com/hc/en-us/articles/39946668931729-How-can-an-employee-change-the-tax-regime
[k27]: https://help.keka.com/hc/en-us/articles/39946743856657-Declaring-investments-for-tax-saving
[k28]: https://help.keka.com/admin/knowledge/how-to-approve-it-declaration-proofs
[k29]: https://help.keka.com/hc/en-us/articles/39946516727185-How-can-an-employee-update-their-previous-income-details
[k30]: https://help.keka.com/hc/en-us/articles/39946614310673-Managing-Form-16-for-your-employees
[k31]: https://help.keka.com/hc/en-us/articles/39946687266193-Generating-TDS-returns-Form-24Q-for-salaried-employees
[k32]: https://help.keka.com/hc/en-us/articles/41208936540177-Gratuity-calculation-on-365-days
[k33]: https://help.keka.com/hc/en-us/articles/39946718082449-Configuring-and-processing-Earned-bonus-on-Keka
[k36]: https://help.keka.com/hc/en-us/articles/39946757222289-Adding-and-Managing-Perks
[k37]: https://help.keka.com/hc/en-us/articles/39946770277009-Processing-a-Full-and-Final-F-F-Settlement
[k39]: https://help.keka.com/hc/en-us/articles/39946746657681-How-to-enable-notice-period-buyout-in-the-Full-and-Final-FnF-settlement
[k40]: https://help.keka.com/admin/knowledge/managing-loan-requests-repayment-and-emis
[k41]: https://help.keka.com/hc/en-us/articles/39946779166865-Using-Advances-in-Expenses-Travel
[k42]: https://help.keka.com/hc/en-us/articles/39946742065425-Managing-loan-categories-and-loan-policies
[k43]: https://help.keka.com/hc/en-us/articles/39946864914577-Understanding-Reimbursable-Components-for-Employees
[k44]: https://help.keka.com/hc/en-us/articles/39946660095761-How-can-an-employee-claim-the-FBP-Flexible-Benefit-Plan-components
[k45]: https://help.keka.com/hc/en-us/articles/39946565811985-How-can-an-employee-download-the-payslip
[k46]: https://help.keka.com/hc/en-us/articles/39946523519377-How-to-manage-and-release-pay-slips
[k47]: https://help.keka.com/hc/en-us/articles/39946563207697-How-to-enable-disable-password-protection-in-payslips
[k48]: https://help.keka.com/hc/en-us/articles/39946710748049-Managing-Helpdesk-Tickets
[k49]: https://help.keka.com/hc/en-us/articles/39946515154577-How-to-manage-payments-and-download-bank-statements
[k50]: https://help.keka.com/admin/processing-salary-through-automation
[k52]: https://help.keka.com/admin/payroll
[k53]: https://help.keka.com/hc/en-us/articles/39946770475153-Accounting-Integration-with-Zoho-Books
[k54]: https://help.keka.com/hc/en-us/articles/43055995694353-Quickbook-Integeration
[k55]: https://help.keka.com/hc/en-us/articles/39946777431057-How-to-Check-or-Download-the-Income-Tax-Computation-of-an-Employee
[k56]: https://help.keka.com/hc/en-us/articles/39946713769617-Adding-and-modifying-legal-entities
[k58]: https://help.keka.com/admin/audit-logs-for-employees-finance
[k59]: https://help.keka.com/hc/en-us
[k60]: https://help.keka.com/hc/en-us/articles/39946819443345-Managing-Finances-Made-Easy-with-Keka-Mobile-app
<!-- greytHR -->
[g1]: https://www.greythr.com/help-admin/payroll/manage-employee-salary-structure/
[g2]: https://greythr.freshdesk.com/support/solutions/articles/1060000066396-how-can-admin-link-attendance-with-payroll-attendance-muster-while-processing-payroll-for-employees
[g3]: https://www.greythr.com/help-admin/payroll-settings/create-edit-pay-item-group/
[g5]: https://www.greythr.com/help-admin/payroll/calculate-process-employee-arrears/
[g7]: https://www.greythr.com/help-admin/statutory-compliance-reports/code-on-wages-2019-guide/
[g9]: https://www.greythr.com/help-admin/payroll/add-retrospective-lop/
[g10]: https://www.greythr.com/help-admin/attendance-management/manage-overtime-records/
[g11]: https://www.greythr.com/help-admin/payroll/supplementary-payroll-greythr/
[g12]: https://www.greythr.com/help-admin/payroll-reports/payroll-reports-monitoring
[g13]: https://www.greythr.com/help-admin/payroll-reports/payroll-reports/
[g15]: https://www.greythr.com/help-admin/payroll/process-employee-payroll/
[g16]: https://www.greythr.com/help-admin/payroll/hold-employee-salary-payout/
[g20]: https://www.greythr.com/help-admin/statutory-compliance-reports/generate-statutory-compliance-reports/
[g21]: https://greythr.freshdesk.com/support/solutions/articles/1060000049443-how-can-admin-enable-voluntary-provident-fund-vpf-configuration-for-my-greythr-account-
[g23]: https://www.greythr.com/help-admin/payroll-settings/map-professional-tax-location/
[g24]: https://www.greythr.com/help-admin/payroll-settings/view-lwf-policies-admin/
[g25]: https://www.greythr.com/help-admin/payroll/view-edit-income-tax-components/
[g26]: https://www.greythr.com/help-ess-web/salary-activities/declare-income-tax-ess
[g28]: https://www.greythr.com/help-ess-web/salary-activities/upload-declare-submit-poi
[g30]: https://www.greythr.com/help-admin/payroll/generate-form-16-greythr/
[g31]: https://www.greythr.com/help-admin/payroll/generate-form-24q-guide/
[g37]: https://www.greythr.com/help-admin/payroll/employee-final-settlement-process/
[g40]: https://www.greythr.com/help-admin/payroll/manage-employee-loans/
[g41]: https://www.greythr.com/help-admin/greythr-integrations/advance-salary-apps-greythr
[g43]: https://www.greythr.com/help-admin/payroll/claim-reimbursement-employee/
[g44]: https://www.greythr.com/help-ess-web/salary-activities/declare-flexible-benefits-plan
[g45]: https://www.greythr.com/help-ess-web/salary-activities/view-download-payslips-greythr
[g46]: https://www.greythr.com/help-admin/payroll-settings/customize-payroll-preferences/
[g48]: https://www.greythr.com/help-ess-web/quick-help/create-view-helpdesk-tickets
[g49]: https://www.greythr.com/help-admin/payroll/manage-employee-salary-transfer/
[g50]: https://www.greythr.com/help-admin/payroll/hsbc-paynow-salary-dispersion/
[g52]: https://www.greythr.com/help-admin/greythr-integrations/integrate-greythr-tally-api/
[g53]: https://www.greythr.com/help-admin/greythr-integrations/greythr-zoho-books-integration
[g54]: https://www.greythr.com/help-admin/greythr-integrations/deliver-jv-files-sftp-greythr/
[g56]: https://www.greythr.com/help-admin/greythr-pro/payroll-insights-dashboard/
[g57]: https://www.greythr.com/help-admin/reports/create-custom-reports-query-builder/
[g59]: https://www.greythr.com/help-admin/greythr-navos/navos-ai-assistant-greythr/
[g60]: https://www.greythr.com/help-ess-mobile/salary-updates
<!-- Zoho Payroll -->
[z1]: https://www.zoho.com/in/payroll/help/employer/settings/set-salary-templates.html
[z2]: https://www.zoho.com/in/payroll/help/employer/settings/set-salary-components.html
[z4]: https://www.zoho.com/in/payroll/help/employer/approvals/salary-revision.html
[z7]: https://www.zoho.com/in/payroll/help/employer/settings/set-statutory-components.html
[z8]: https://www.zoho.com/in/payroll/kb/employer/pay-runs/import-payable-days.html
[z9]: https://www.zoho.com/in/payroll/help/employer/pay-runs/
[z12]: https://www.zoho.com/in/payroll/help/employer/settings/validation-rules.html
[z13]: https://www.zoho.com/in/payroll/kb/employer/pay-runs/comparison-report.html
[z15]: https://www.zoho.com/in/payroll/help/employer/settings/record-locking.html
[z16]: https://www.zoho.com/in/payroll/help/employer/pay-runs/salary-withhold.html
[z21]: https://www.zoho.com/in/payroll/kb/employer/general/how-to-add-vpf.html
[z23]: https://www.zoho.com/in/payroll/kb/employer/settings/configure-professional-tax.html
[z24]: https://www.zoho.com/in/payroll/kb/employer/settings/enable-labour-welfare-fund.html
[z25]: https://www.zoho.com/in/payroll/kb/employer/proof-of-investments/payroll-support-new-tax-regime.html
[z26]: https://www.zoho.com/in/payroll/help/employer/it-declaration.html
[z28]: https://www.zoho.com/in/payroll/help/employer/poi.html
[z29]: https://www.zoho.com/in/payroll/help/employer/employees/rehire-employees.html
[z30]: https://www.zoho.com/in/payroll/help/employer/taxes-and-forms/form-16.html
[z31]: https://www.zoho.com/in/payroll/help/employer/taxes-and-forms/form-24q.html
[z33]: https://www.zoho.com/in/payroll/kb/employer/settings/enable-statutory-bonus.html
[z36]: https://www.zoho.com/in/payroll/help/vehicle-perquisite.html
[z37]: https://www.zoho.com/in/payroll/help/employer/employees/employee-exits.html
[z40]: https://www.zoho.com/in/payroll/help/employer/loans/
[z41]: https://www.zoho.com/in/payroll/kb/employer/loans/does-zoho-payroll-handle-loans.html
[z42]: https://www.zoho.com/in/payroll/kb/employer/loans/what-is-perquisite.html
[z43]: https://www.zoho.com/in/payroll/help/employee/portal-reimbursements.html
[z44]: https://www.zoho.com/in/payroll/help/employee/portal-fbp.html
[z45]: https://www.zoho.com/in/payroll/help/employer/settings/set-payslip-template.html
[z46]: https://www.zoho.com/in/payroll/kb/employer/pay-runs/how-to-download-email-payslips.html
[z49]: https://www.zoho.com/in/payroll/help/employer/pay-runs/
[z50]: https://www.zoho.com/in/payroll/help/employer/direct-deposit/direct-deposit-icici.html
[z51]: https://www.zoho.com/in/payroll/help/employer/taxes-and-forms/challans.html
[z53]: https://www.zoho.com/in/payroll/help/employer/integrations/integrations-books.html
[z57]: https://www.zoho.com/in/payroll/help/employer/reports/attendance-reports.html
[z58]: https://www.zoho.com/in/payroll/help/employer/reports/activity-logs.html
[z60]: https://www.zoho.com/in/payroll/kb/employee/employee-portal/can-employees-access-portal-mobile.html
<!-- Darwinbox (public API reference; help site is login-gated) -->
[d]: https://api-docs.darwinbox.com/
<!-- RazorpayX Payroll -->
[r1]: https://razorpay.com/docs/payroll/multiple-salary-structure/
[r3]: https://razorpay.com/docs/payroll/component-library/
[r4]: https://razorpay.com/docs/payroll/salary/
[r5]: https://razorpay.com/docs/payroll/run-payroll/
[r9]: https://razorpay.com/docs/payroll/leaves/
[r10]: https://razorpay.com/docs/payroll/overtime-pay/
[r11]: https://razorpay.com/docs/payroll/bulk-one-time-payment/
[r12]: https://razorpay.com/docs/payroll/tds/form-24Q/
[r14]: https://razorpay.com/docs/payroll/approval-workflow/
[r20]: https://razorpay.com/docs/payroll/provident-fund/
[r22]: https://razorpay.com/docs/payroll/statutory-compliance/
[r23]: https://razorpay.com/docs/payroll/professional-tax/
[r25]: https://razorpay.com/docs/payroll/tds/
[r27]: https://razorpay.com/docs/payroll/employees/declarations/
[r28]: https://razorpay.com/docs/payroll/tax-verifications/
[r29]: https://razorpay.com/docs/payroll/exceptional-cases/
[r32]: https://razorpay.com/docs/payroll/resignation/
[r35]: https://razorpay.com/docs/payroll/faqs/
[r36]: https://razorpay.com/docs/payroll/compensation/perquisites/
[r40]: https://razorpay.com/docs/payroll/loans/
[r41]: https://razorpay.com/docs/payroll/advance-salary/
[r43]: https://razorpay.com/docs/payroll/reimbursements/
[r44]: https://razorpay.com/docs/payroll/component-library/flexible-benefits/
[r45]: https://razorpay.com/docs/payroll/employees/payslips-form16/
[r50]: https://razorpay.com/docs/payroll/payroll-payouts/
[r52]: https://razorpay.com/docs/x/accounting/tally/account-statement
[r53]: https://razorpay.com/docs/x/accounting/zohobooks/payouts/
[r57]: https://razorpay.com/docs/payroll/audit-reporting/
[r60]: https://razorpay.com/docs/payroll/employees/whatsapp-integration/
