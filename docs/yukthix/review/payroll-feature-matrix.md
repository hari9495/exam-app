# Payroll feature matrix: YukthiX vs Keka, greytHR, Zoho Payroll, Darwinbox, RazorpayX Payroll (14 Dec 2026, version 2)

Inputs:
- [functional-review-03-payroll.md](functional-review-03-payroll.md) and decisions 3241-3245 in [compare-summary.md](../reference/competitor-notes/compare-summary.md) (already decided, not asked again).
- The CA question list sent this week: `docs/yukthix/reference/statutory/CA-questions-2026-12.docx` (59 questions). Questions already there are referred to as "CA Q.." and are not asked again.
- Deep competitor notes (14 Dec 2026), in `docs/yukthix/reference/competitor-notes/`: [payroll-deep-keka.md](../reference/competitor-notes/payroll-deep-keka.md), [payroll-deep-greythr.md](../reference/competitor-notes/payroll-deep-greythr.md), [payroll-deep-zoho.md](../reference/competitor-notes/payroll-deep-zoho.md), [payroll-deep-darwinbox.md](../reference/competitor-notes/payroll-deep-darwinbox.md), [payroll-deep-razorpayx.md](../reference/competitor-notes/payroll-deep-razorpayx.md).
- Version 1 of this matrix (60 rows) used medium-depth sources ([payroll-research-2026-12.md](../reference/competitor-notes/payroll-research-2026-12.md)). Row numbers 1-60 are kept. New rows are 61-81.

## How to read this
- **YukthiX column:** every row was checked again in the code on branch `test/yukthix-main` (commit `b6c3b702e`, 14 Dec 2026), read-only, with Grep. Nothing was built or run.
  - `api/` = `apps/api/src/`. `mig/` = `apps/api/prisma/migrations/`. `web/` = `apps/web/app/yx/(app)/payroll/`. `ui/` = `packages/yx-ui/src/screens/pay/`.
  - **Yes** = built and wired. **Partial** = built with a known gap (the gap is named). **No** = not built.
- **Competitor columns:** **?** means the public material says nothing. It does **not** mean the product lacks the feature. **No** is used only when the vendor's own docs say it is not done. "(marketing)" means the claim comes only from a product page.
- **How good the evidence is, by competitor (version 2)**
  - **Keka:** much better than version 1. The public Zendesk Help Center API returned all 2,435 articles; 458 payroll articles were read in full. Links go to `help.keka.com/hc/en-us/articles/<id>` (the page itself may ask for a sign-in; the article id is the reference). About 75 articles were empty video stubs, so a few areas (VPF, rounding, bank partners) are thin.
  - **greytHR:** about 60 admin help articles read in full (from the help site's page data), plus 29 monthly release digests (Apr 2024-Oct 2026). The plan comparison is only images.
  - **Zoho Payroll:** help, knowledge base and release notes (Jan 2025-Sep 2026). Some articles gave only search snippets (Form 16 body, direct deposit, ECR how-to). Some Zoho pages still show old PF figures.
  - **Darwinbox:** still the weakest. The help site needs a sign-in and no payroll API is published. Cells come from product pages, a Sep 2024 press release, a blog and a public list of Darwinbox connector tool names. Most are "(marketing)" and prove only that a feature is claimed.
  - **RazorpayX:** all 80 payroll doc pages and all 142 help-centre articles read. Some doc pages contradict each other (old PF ceiling, ESI due date); the notes mark these and the newer page is used here.
- **Forms 130 / 138 (Income-tax Act 2025):** a competitor that names only Form 16 or 24Q gets Partial on rows 30-31. Form 138 is due from Q1 of tax year 2026-27; Form 130 is first due by 15 Jun 2027.

## Matrix (81 rows)

### A. Salary structure
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 1 | CTC salary templates | **Yes**: `api/payroll/structures.service.ts:170` (templates per legal entity); `web/templates` | [Yes][k1] (range-based, custom, daily, hourly) | [Partial][g1] (pay item groups and CTC type; no template builder article) | [Yes][z1] | [Yes][d2] (marketing) | [Yes][r1] (multiple structures, Apr 2026) |
| 2 | Formula-based components | **Yes**: `api/payroll/payroll-5b.controller.ts:232` `formulas/check`; `api/payroll/structure.ts` | [Yes][k2] | [Yes][g1] | [Yes][z2] (Professional plan) | [Yes][d2] (formula builder, marketing) | [Partial][r3] (% of CTC or fixed only) |
| 3 | Custom earning / deduction components | **Yes**: `payroll-5b.controller.ts:208-226` `components`, `components/starter`; `web/components` | [Yes][k3] | [Yes][g3] | [Yes][z2] | [Yes][d2] (marketing) | [Yes][r3] (32 earnings, 18 deductions) |
| 4 | Effective-dated salary revisions | **Yes**: `payroll-5b.controller.ts:275` `employees/:id/compensation-changes`, `:281` letter; setting `payroll.mid_period.revision` (`api/org-structure/settings-registry.ts:824`) | [Yes][k4] | [Yes][g1] | [Yes][z4] | [Partial][d1] (fed from Compport, marketing) | [Yes][r4] |
| 5 | Automatic arrears | **Yes**: `api/payroll/arrears.service.ts`, `arrears-jobs.ts`; setting `payroll.arrears.auto_draft` (`settings-registry.ts:776`); `web/arrears` | [Yes][k5] (PF and ESI arrears too) | [Yes][g5] | [Yes][z5] | [Partial][d1] (marketing) | [Yes][r4] |
| 6 | Pay bands / grades tied to salary | **Partial**: grade ranges and compa-ratio for pay review only (`api/performance/comp.service.ts`, `comp-rules.ts`); design `ui/pay-39-pay-band.stories.tsx`; not linked to payroll templates | [Partial][k6] (salary ranges by CTC; compa-ratio analytics) | [Partial][g1] (revision planner by band) | ? | [Partial][d2] (pay-scale groups, marketing) | ? |
| 7 | Labour-code 50% wage rule (add-back) | **Yes**: every run, `api/payroll/calc.ts:225-228` (`codeWage`; add-back feeds PF, ESI, gratuity, bonus); rule `IN.WAGES-CODE` (`api/statutory/packs/in.json`) | [Partial][k7] (guide; admin edits formulas) | [Partial][g7] (no automatic restructuring) | [Partial][z7] (wage flag per component) | ? | ? (labour codes not mentioned) |

### B. Pay run
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 8 | Attendance / LOP into the run | **Yes**: `api/payroll/payroll-5c.controller.ts:200-206` `lop-inputs/:month`; `:132` `runs/:id/input-sources`; `web/inputs` | [Yes][k8] | [Yes][g8] | [Yes][z8] | [Yes][d4] (marketing) | [Yes][r9] |
| 9 | LOP reversal (past months) | **Yes**: `api/payroll/payroll.controller.ts` `corrections/lop-reversal`; `ui/lop-reversal.test.tsx` | [Yes][k9] (3 months back) | [Yes][g8] (reversal and retrospective LOP) | [Yes][z9] (3 months back) | [Partial][d1] (delta re-processing, marketing) | [Partial][r9] (typed into arrears) |
| 10 | Overtime pay | **Yes**: `calc.ts:200-208` (normal / week-off / holiday multipliers on the ordinary rate) | [Yes][k10] | [Yes][g10] (OT register and OT payslip) | [Yes][z2] (Premium plan) | [Partial][d1] | [Yes][r10] (Payroll 2.0) |
| 11 | One-time inputs, bulk upload | **Yes**: `payroll-5c.controller.ts:212-232` `one-time-pays`, `one-time-pays/bulk`; setting `payroll.one_time_review_above` (`settings-registry.ts:797`) | [Yes][k11] | [Yes][g1] | [Yes][z9] | [Yes][d1] | [Yes][r11] (500 rows max) |
| 12 | Pre-run validation | **Yes**: `api/payroll/runs.service.ts:587` `readiness()`, `:633` `waive()` with a reason, `:220` `notReadyPeople()` | [Yes][k12] (errors and guided fixes) | [Yes][g12] (anomalies report; missing bank details excluded) | [Yes][z12] (setup gates, validation rules) | [Partial][d4] (checklists, AI anomaly flags, marketing) | [Yes][r24q] (Finalisation Error Report, Missing Information) |
| 13 | Variance vs last month | **Yes**: `payroll-5c.controller.ts:163-169` `runs/:id/variances` + acknowledge; setting `payroll.variance_threshold_pct` (`settings-registry.ts:780`) | [Yes][k13] (two-month reconciliation reports) | [Yes][g13] (difference report) | [Yes][z13] | [Yes][d4] (last month and same month last year, marketing) | ? |
| 14 | Maker-checker approval | **Yes**: `runs.service.ts:1341` `submit()`, `:1413` `decide()`; setting `payroll.settings.second_person` (`settings-registry.ts:63`) | [Yes][k14] (rule-based chains) | ? (workflows only for loans, revisions, claims) | [Yes][z16a] (simple, multi-level, custom; Professional plan) | [Yes][d4] (e-approval, marketing) | [Yes][r14] (Elite plan and up; 1-2 levels, N of M) |
| 15 | Payroll lock / reopen | **Yes**: `api/payroll/periods.service.ts:15-18` (pay periods and lock); `payroll.controller.ts:82` `reopen-requests` with a two-person approval | [Yes][k15] (roll back all or selected people; cannot be undone) | [Yes][g15] (lock and unlock) | [Yes][z9] (reject and recall while unpaid) | [Partial][d1] (delta re-processing, marketing) | [No][r5] (nothing changes after execution) |
| 16 | Salary hold and release | **Yes**: `payroll-5c.controller.ts:251-263` `holds`, `holds/:id/release` | [Yes][k16] (processing hold, payout hold, partial hold) | [Yes][g16] (stop vs hold; held pay not taxed again) | [Yes][z16] | [Partial][d2] (hold salary report) | [Partial][r5] (skip, stop and resume) |
| 17 | Off-cycle / supplementary runs | **Yes**: `runs.service.ts:61` kinds bonus / arrears / correction / payment, plus F&F; `payroll-5c.controller.ts:119` `corrections/:cid/offcycle`; `web/runs` | [Yes][k17] | [Yes][g11] (pre- or post-regular supplementary run) | [Yes][z9] (off-cycle, one-time, resettlement) | [Partial][d2] (marketing) | [Partial][r5] ("skip all except one") |
| 18 | Weekly / fortnightly pay | **Yes**: `api/payroll/frequency.ts:18` `subPeriods()`, used at `runs.service.ts:176`; design `ui/pay-29-frequency-runs.stories.tsx` | [Partial][k18] (India: monthly cycle; daily, hourly, piece rates) | ? | [Partial][z1] (frequencies listed, marketing; People sync monthly only) | [Partial][d4] (marketing) | ? |
| 19 | Joiner / leaver proration | **Yes**: `calc.ts:178-195` segment proration; settings `payroll.mid_period.join`, `.exit`, `.cutoff_day` (`settings-registry.ts:822-823`) | [Yes][k19] | ? | [Yes][z2] | ? | [Yes][r4] |

### C. Statutory
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 20 | PF + ECR file | **Yes**: PF in `calc.ts:248-283`; `api/statutory/filing-files.ts:38` `ecrFile()` with NCP days (`:34`, `:51`); 25,000 ceiling dated 17 Sep 2026 (`mig/202617z0000401_pf_ceiling_tn_pt`, `api/payroll/pf-ceiling.spec.ts`) | [Yes][k20] (ECR with NCP days, arrear ECR) | [Yes][g20] | [Yes][z7] (EPF ECR report) | [Partial][d1] (PF ECR arrears report, marketing) | [Yes][r20] (files the ECR itself) |
| 21 | VPF | **Yes**: `calc.ts:277` (VPF % of PF wage); `api/payroll/dto-5b.ts:384` `vpfPercent` | [Yes][k21] (inside PF override) | [Yes][g21] | [Yes][z21] | ? (not public) | [Yes][r20] |
| 22 | ESI + contribution file | **Yes**: `calc.ts:284-290` (contribution-period cover, ₹176 daily-wage exemption); `filing-files.ts:67` `esiFile()` | [Yes][k22] (ESI on arrears too) | [Yes][g20] (Form 7, challan) | [Yes][z7] (ESIC return) | [Partial][d1] (marketing) | [Yes][r22] (pays and files) |
| 23 | Professional tax, state-wise | **Partial**: 21 states/UTs in `in.json` and migrations (`IN.PT`: KA, TN, MH, TS, AP, GJ, WB, MP, AS, MZ, SK with slabs; DL, HR, UP, RJ, UK, HP, AR, JK, CH as "no PT"; Odisha repealed from Apr 2026, `mig/202617z0000464`); PT by each person's work state (`calc.ts:294`); `filing-files.ts:90` `ptFile()`. Not seeded: Kerala, Bihar, Jharkhand, Manipur, Nagaland, Tripura, Meghalaya, Puducherry, Punjab development tax; Goa and Chhattisgarh not marked "no PT" (review A2) | [Yes][k23] (Tamil Nadu by local body; WB Oct 2026) | [Yes][g23] (slabs kept and pushed by greytHR) | [Yes][z23] | [Partial][d1] (marketing) | [Partial][r23] (home state only unless set by hand) |
| 24 | Labour welfare fund | **Partial**: 11 states (`IN.LWF` in `in.json`; `mig/202617z0000469_lwf_secondary_states`, `mig/202617z0000851_lwf_supervisors`); `filing-files.ts:106` `lwfFile()`. Missing: Haryana (the rate rule exists in `calc.ts:316` but no Haryana set), Goa, MP, Chhattisgarh, Kerala (review A3) | [Yes][k24] (16 states; Kerala IT/ITES ₹100 + ₹100) | [Yes][g24] (state policies updated by greytHR) | [Yes][z24] | [Partial][d1] (marketing) | [Partial][r22] (deducts only; not paid or filed) |
| 25 | TDS, new regime | **Yes**: `api/payroll/tax.ts`; `IN.TDS` TY2026-27 in `in.json` (s.392, rebate to 12 lakh, marginal relief) | [Yes][k25] | [Yes][g25] | [Yes][z25] | [Yes][d1] (marketing) | [Yes][r25] (s.392 codes) |
| 26 | Old regime + employee choice | **Yes**: `api/payroll/tax.controller.ts:55` `me/regime-compare`, `:98` `me/regime-request` | [Yes][k26] | [Yes][g26] (up to 4 plans compared) | [Yes][z26] | [Yes][d1] (marketing) | [Yes][r25] (admin must reverse a choice) |
| 27 | IT declarations | **Yes**: `tax.controller.ts:66-71` `me/declarations`, `:153-159` `windows`; `web/tax-declare` | [Yes][k27] | [Yes][g26] | [Yes][z26] | [Yes][d1] (marketing) | [Yes][r27] |
| 28 | Proof upload and verification | **Yes**: `tax.controller.ts:77` `me/proofs/:lineId`, `:180-200` proof queue and decision; `web/proofs` | [Yes][k28] (partial approval with reasons) | [Yes][g28] (item-level review, re-release) | [Yes][z28] (partial approval, processing month) | [Yes][d1] (marketing) | [Yes][r28] (Razorpay staff can verify in January) |
| 29 | Previous-employer income | **Yes**: `tax.controller.ts:85-90` `me/form12b`, `:207-220` review; `api/payroll/imports.service.ts:12` | [Yes][k29] | [Yes][g25] | [Yes][z26] | [Yes][d1] (Form 12B report, marketing) | [Yes][r29] |
| 30 | Form 16 / **Form 130** | **Yes**: `api/payroll/documents.service.ts:30-56` (kinds form16 and form130); `api/payroll/statutory.controller.ts:271` `form130/batch`; TRACES Part A matched by PAN (`api/payroll/statutory-registers.service.ts:30`, `:404-465`) | [Partial][k30] (one FAQ names "Form 130 (formerly Form 16)"; the steps are Form 16) | [Partial][g30] (Form 16 only) | [Yes][z30] (Form 130 from tax year 2026-27, Standard plan) | [Partial][d1] (Form 16 only) | [Partial][r25] (Form 16 only; Form 130 not named) |
| 31 | Form 24Q / **Form 138** | **Yes**: `api/payroll/statutory-filings.service.ts:31` (`24Q` for old periods, `138` for TY 2026-27), `:1289` file kind; `api/statutory/etds.ts`, `fvu.ts`; `.fvu` upload check `statutory.controller.ts:211` | [Partial][k31] (24Q only) | [Yes][g31] (names Form 138; FVU 1.1) | [Yes][z31] (menu shows "Form 24Q (Form 138)") | [Partial][d1] (24Q only) | [Partial][r24q] (24Q only) |
| 32 | Gratuity | **Yes**, one gap: `gratuity` / `gratuityDue` in `api/statutory/evaluator.ts:270-295` (₹20 lakh cap, 15/26; fixed-term 1 year under `IN.SS-CODE`); used in `api/payroll/fnf.service.ts`; liability in `api/payroll/actuarial.service.ts`. Gap: eligibility needs 5 *completed* years; the 240-day / 190-day rule for the fifth year is not built | [Yes][k32] (5- or 6-day week: 190 / 240 days; fixed-term 1 year) | [Partial][g7] (fixed-term 1-year note; no calculator article) | [Partial][z37] (a component only; no eligibility check) | [Partial][d1] (named only, marketing) | ? (not documented; F&F form says do not enter it) |
| 33 | Statutory bonus (Code on Wages) | **Yes**: `api/payroll/bonus.service.ts`, `bonus-form-c.ts`; settings `payroll.bonus.*` (`settings-registry.ts:810-821`); `mig/202617z0000465_bonus_code_on_wages` | [Partial][k33] (earned-bonus accrual; Payment of Bonus rules not covered) | [Partial][g20] (Form C, bonus register) | [Yes][z33] (8.33-20%, Standard plan) | ? | ? (no statutory bonus found) |
| 34 | Minimum wage check | **Partial**: check in `calc.ts:326`, `:477`, but it compares gross (not Code "wages") and skips any month with unpaid days; tables only for Karnataka and Tamil Nadu (`api/statutory/packs/in-min-wages.json`) (review A1; decisions 3241, 3245; CA Q53-59) | ? | [Partial][g20] (registers and returns only; no check) | [Partial][z7] (state minimum used for bonus only) | ? | ? (docs only tell admins to check it themselves) |
| 35 | Statutory registers | **Yes**: `api/payroll/statutory-registers.service.ts`; `IN.REGISTERS` in `packs/in-filing.json`; freeze and sign (`statutory.controller.ts:281-315`); `web/registers` | [Partial][k35] (state and act-wise compliance reports) | [Yes][g20] (PF, ESI, Bonus, Maternity, S&E, min-wage and CLRA forms) | [Partial][z17] (EPF, ESI, PT, LWF reports only) | [Partial][d2] (managed service, marketing) | [Partial][r10] (overtime register only) |
| 36 | Perquisite valuation | **Partial** (was Yes): `api/payroll/dto-5e.ts:245-262` takes car / accommodation / loan / ESOP / other as a hand-entered **annual value**; `tax.controller.ts:267-279`. Only the loan perquisite is worked out (`IN.PERQ-LOAN`, `calc.ts:354`) | [Yes][k36] (fixed, formula or per-person; employer-borne tax s.192(1A)) | [Partial][g12ba] (perquisite tab, Form 12BA mapping) | [Yes][z36] (car value from cc and driver, 2026 values; Form 12BA) | [Partial][d2] (marketing) | [Partial][r36] (value entered by hand) |

### D. Full and final settlement
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 37 | F&F settlement in payroll | **Yes**: `api/payroll/fnf.service.ts` (F&F off-cycle run, 2-working-day deadline, held lines, nominee payout); `web/fnf` | [Yes][k37] (plus resettlement after exit) | [Yes][g37] (6-step form, resettlement) | [Yes][z37] (plus resettlement run) | [Partial][d2] (marketing) | [Yes][r32] |
| 38 | Leave encashment | **Yes**: `fnf.service.ts`; setting `payroll.leave_encashment_basis` (`settings-registry.ts:787`) | [Yes][k37] (policy formula; capped at balance) | [Yes][g37] | [Partial][z37] (a component; calculation not documented) | ? | [Yes][r32] (days or amount) |
| 39 | Notice pay recovery / payout | **Yes**: `fnf.service.ts`; setting `payroll.notice_shortfall` (`settings-registry.ts:788`) | [Yes][k39] (buy-out policy formula) | [Yes][g37] (shortfall days worked out) | [Yes][z37] | ? | ? (manual line only) |

### E. Loans and advances
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 40 | Loans with EMI schedule | **Yes**: `payroll-5c.controller.ts:271-294` `loans`, repayments, schedule changes; `api/payroll/loan-rules.ts` | [Yes][k40] (policies, multi-level approval) | [Yes][g40] (1-5 approval levels) | [Yes][z40] (no loan approval workflow) | [Partial][d1] (marketing) | [Yes][r40] |
| 41 | Salary advance | **Yes**: `loan-rules.ts:23` kind `advance`; earned-wage access `api/payroll/ewa.service.ts`; `web/ewa` | [Partial][k41] (expense cash advances) | [Partial][g41] (partner apps) | [Yes][z41] | [Partial][d1] (marketing) | [Yes][r41] |
| 42 | Loan perquisite for tax | **Partial** (was Yes): `payroll-5c.controller.ts:301` `loans/:id/perquisite`; `IN.PERQ-LOAN` (`packs/in-tax.json`, `mig/202617z0000491_loan_perquisite`). The TY 2026-27 set still exempts loans up to **₹20,000**; greytHR, Zoho and RazorpayX use **₹2,00,000** from 1 Apr 2026 | [Yes][k42] (SBI rate per category) | [Yes][g-itr] (₹2,00,000 from Apr 2026) | [Yes][z40] (₹2,00,000 from Apr 2026) | ? | [Yes][r40] (perquisite % typed by hand) |

### F. Reimbursements and flexi benefits
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 43 | Reimbursement claims with bills, paid in payroll | **Yes**: `api/expenses/claims.service.ts:1154` (approved claims become next month's one-time pay) | [Yes][k43] | [Yes][g43] (monthly cut-off, separate payslip) | [Yes][z43] | [Yes][d5] (T&E flows into payroll, marketing) | [Yes][r43] (also instant OCR claims) |
| 44 | Flexible benefit plan | **Yes**, one gap: `api/payroll/flex.ts`, `flex.controller.ts`; `web/flexible-benefits`. Gap: the 2026-27 tax limits (meal ₹200, gifts ₹15,000 and so on) are not preloaded; HR types amounts | [Yes][k44] (change only at year start, joining or revision) | [Yes][g44] | [Yes][z44] | [Yes][d2] (marketing) | [Yes][r44] (2026-27 limits listed; employer NPS pre-built) |

### G. Payslips
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 45 | Payslip PDF | **Yes**: `api/payroll/payslip-pdf.ts`; `payroll-5d.controller.ts:156` `me/payslips/:id/pdf` (watermarked, hashed) | [Yes][k45] | [Yes][g45] | [Yes][z45] | [Yes][d3] | [Yes][r45] (live preview of this month) |
| 46 | Email payslips | **Yes** (a single-use link by email, not an attachment): `api/payroll/payslips.service.ts:113` setting `payroll.payslip_email`; `payroll-5d.controller.ts:162-171` | [Yes][k46] | [Yes][g46] | [Yes][z46] | ? | [Partial][r45] (old payslips as a ZIP) |
| 47 | Password-protected payslip | **Partial**: AES-256 support in `payslip-pdf.ts:84-85`, and the setting label says "password-protected" (`settings-registry.ts:796`), but neither caller passes a password (`payslips.service.ts:352`, `:359`) | [Yes][k47] (PAN in capitals) | [Yes][g46] | [Yes][z45] | ? | ? (not documented) |
| 48 | Payslip queries | **Yes**: `payroll-5d.controller.ts:178-196` `me/payslips/:id/queries`, `queries`; `web/payslip-queries` | [Partial][k48] (general helpdesk) | [Yes][g48] | [Partial][z60] ("contact admin" in portal) | [Partial][d1] | ? |

### H. Payouts
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 49 | Bank transfer file | **Yes**: `api/payroll/payout.service.ts:281-283` `writeBankFile`; layouts `api/statutory/packs/in-bank-formats.json` (generic NEFT/RTGS only); second-person release `payroll-5d.controller.ts:53` | [Yes][k49] (transfer statement, split batches) | [Yes][g49] (any bank template; missing IFSC excluded) | [Yes][z9] (bank advice with password) | ? (not found) | [No][r50] (pays directly; no file) |
| 50 | Direct salary payout via bank API | **No**: `payout.service.ts` writes files and takes uploaded results. Decided: partner payouts after launch (decision 3242) | [Partial][k17] ("salary payment automation" referenced; no setup article) | [Partial][g50] (HSBC only) | [Yes][z50] (ICICI, HSBC, Axis early access; Zoho Payments from any bank, ₹3 a person) | ? (not found) | [Yes][r50] (IMPS, NEFT above ₹2 lakh) |
| 51 | Pay statutory challans from the product | **No**: `statutory-filings.service.ts:389-397` prepares and tracks TDS challans; PF/ESI/PT challans are recorded only. Decided: through a partner after launch (decision 3242) | [No][k20] (download and upload by hand) | [No][g-remit] (records the remittance only) | [No][z7] ("does not deposit or file") | ? | [Yes][r22] (TDS, PF, ESI, PT; not LWF; Karnataka PT paused since Sep 2024) |

### I. Accounting
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 52 | Tally | **Yes**: `api/payroll/ledger.service.ts:359-369` Tally XML voucher file | [Yes][k52] (component mapping to Tally) | [Yes][g52] (Tally API sync) | ? | ? | [Partial][r52] (bank statement lines only) |
| 53 | Zoho Books | **Partial**: `ledger.service.ts:371` CSV import file; no API sync | [Yes][k53] (API export of journals) | [Yes][g53] | [Yes][z53] | ? | [Partial][r53] (payouts as expenses) |
| 54 | Other ERP journals | **Yes**: `ledger.service.ts:343` formats csv, tally, zoho, sap, oracle, with cost centres; setting `payroll.journal.format` (`settings-registry.ts:779`) | [Yes][k54] (QuickBooks) | [Yes][g-xero] (Xero sync; JV by SFTP) | ? | [Partial][d1] (ERP journal integration, marketing) | [Partial][r-int] (QuickBooks; no journal file) |

### J. Self-service, scale, controls, AI, mobile
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 55 | ESS tax worksheet + regime comparison | **Yes**: `tax.controller.ts:45-61` `me/workspace`, `me/regime-compare`, `me/tax-sheet` | [Partial][k55] (computation and switch; comparison article is a stub) | [Yes][g26] | [Yes][z26] | [Partial][d1] (tax sheets; no comparison stated) | [Yes][r27] |
| 56 | Multiple legal entities | **Yes**: `legalEntityId` on templates, groups and runs (`structures.service.ts:170`); `payroll-5b.controller.ts:61` `setup/entities`; `api/payroll/pay-access.ts:98` `entitiesFor` | [Yes][k56] (pay groups per entity) | [Partial][g-file] (filing locations per branch) | [Partial][z1] (separate organisations and subscriptions) | [Partial][d4] (marketing) | ? (one account per entity, it seems) |
| 57 | Payroll reports | **Yes**: `api/payroll/payroll-reports.controller.ts`, `reports.service.ts`; `web/reports` | [Yes][k13] (plus custom report builder) | [Yes][g57] | [Yes][z17] (41 reports) | [Yes][d2] (marketing) | [Partial][r57] (custom reports made by Razorpay staff) |
| 58 | Audit trail | **Yes**: `api/payroll/audit.service.ts`, `audit-chain.ts`; `payroll.controller.ts:202` `audit/chain/verify` (hash chain); `web/audit` | [Yes][k58] (finance audit report) | [Yes][g12] | [Yes][z58] | [Partial][d4] (marketing) | [Partial][r57] (little detail) |
| 59 | AI / chat for payroll | **No**: Ask YukthiX tools are only `team.leave_calendar`, `leave.balance`, `leave.my_requests`, `attendance.my_days`, `requests.my_status`, `policies.search` (`api/copilot/copilot-tools.ts:86-149`) | [Partial][k-mkt] (AI pre-run checks, marketing) | [Partial][g59] (NAVOS) | [Partial][z-new] (Ask Zia in portal, early access) | [Partial][d1] (AI anomaly flags, Payroll Agent, marketing) | ? |
| 60 | Mobile payslips | **Partial**: installable web app (`apps/web/app/manifest.ts`) with push (`apps/web/public/yx-sw.js`); no native app | [Yes][k60] | [Yes][g60] | [Yes][z60] | [Yes][d3] (marketing) | [Partial][r60] (WhatsApp and Slack; no app) |

### K. New rows from the deep notes
| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX |
|---|---|---|---|---|---|---|---|
| 61 | Vendor files the returns itself (24Q/138, ECR, ESI, PT) | **No**: `statutory-filings.service.ts:877-881` `transmit()` always answers "No filing partner is connected yet; file it yourself on the portal and record the reference" (`statutory.controller.ts:141`) | [No][k20] (manual upload to EPFO, ESIC, TRACES) | [No][g31] (admin uploads to portals) | [No][z7] | [Partial][d1] (managed service through partner Aprajitha, marketing) | [Yes][r22] (24Q, 26Q, ECR, ESI, PT; not LWF; no nil returns) |
| 62 | TDS correction (revised) returns and nil months | **Yes**: `statutory-filings.service.ts:1403` `correction()` of a filed return; `statutory.controller.ts:228` `tds-returns/:id/correction`; `:235-241` `tds-nil-months` | ? | ? | ? ("correction returns not documented") | ? | [No][r22] (no corrections, no nil returns) |
| 63 | Form 16 / 130 digital signing | **Partial**: built to accept a PDF signed by the company's USB DSC token and check it (CCA roots, revocation): `api/documents/signing.ts:25-39` (`usb-helper` mode), `payroll.controller.ts:253-260` `documents/:id/signature`, `documents.service.ts:333-360`. The signing helper tool itself is **not in this repo**, so in practice there is no way to sign yet | [Yes][k-sign] (Keka Document Signer desktop app + DSC; merges Part A and B) | [Yes][g30] (greytHR Digital Signer, Windows + eToken) | [Yes][z-sign] (Windows Form 16 Signer + USB DSC; Zoho Sign not allowed) | ? | [Partial][r25] (unsigned by default; customer signs and emails back) |
| 64 | September 2026 PF ceiling month (17 Sep change) | **Partial**: no split at 17 Sep. The PF rule is picked by the period's **end date** (`calc.ts:145`, `:151`), so the whole of September 2026 uses ₹25,000. Joiners, leavers and mid-month revisions get ₹25,000 scaled by the days in each part (`calc.ts:257-259`); `pf-ceiling.spec.ts:10-15`. Waiting for CA Q30 and Q31 | [Partial][k-pf] (splits 1-16 at ₹15,000 and 17-30 at ₹25,000; manual for joiners, revisions, exits) | [Partial][g-pf] (admin picks September or October as the start month) | [Partial][z-new] (from October 2026 payrolls; migration tool) | ? | [Yes][r-blog] (customer chose ₹25,000, ₹15,000 or prorated for September) |
| 65 | EDLI ceiling and PF admin charges after 17 Sep 2026 | **Partial, flag**: EDLI stays on **₹15,000 (₹75 a month max)** in the 2026-v2 rule set (`mig/202617z0000401_pf_ceiling_tn_pt`: `"edliCeiling":"15000"`; `evaluator.ts:78`; test `pf-ceiling.spec.ts:24-28` expects ₹75). Admin charges are 0.5% of the wage PF was paid on (`calc.ts:281`), with the ₹500 establishment minimum on the challan. CA Q29 sheet says "we assume ₹25,000" but the code does not | [Yes][k-edli] (EDLI on ₹25,000, max ₹125; admin 0.5% not capped; EDLI exemption switch) | ? | [Partial][z7] (help still says EDLI max ₹75) | ? | ? (EDLI and admin can sit in CTC; ₹500 billed if under 7 staff) |
| 66 | Karnataka PT | **Yes**: `IN.PT IN-KA 2025-v1` in `in.json` (nil below ₹25,000; ₹200, ₹300 in February); `ptFile()` (`filing-files.ts:90`); due dates `packs/in-dues.json` (IN-KA) | [Yes][k23] | [Yes][g-pt] (Karnataka slab change pushed) | [Yes][z23] | [Partial][d1] | [Partial][r23] (deducted; automatic payment paused since Sep 2024) |
| 67 | PF on actual wage or restricted to the ceiling | **Yes**: per person `pfOnActualWage` (`dto-5b.ts:386`) with a company default `pf.on_actual_wage` (`runs.service.ts:1056`); used in `calc.ts:262` | [Yes][k-pf] | ? | [Yes][z7] | ? | [Yes][r20] (ceiling, or Basic only) |
| 68 | Employer PF / ESI / gratuity inside or outside CTC | **Yes**: `api/payroll/structure.ts:88` `inCtcOf()` with `employerPfInCtc`, `employerEsiInCtc`, `gratuityInCtc` | [Yes][k-pf] (inside or outside; hide from payslip) | [Yes][g46] (which components count in CTC) | [Yes][z7] | ? | [Yes][r20] |
| 69 | Bank account check (penny drop) | **Partial**: a second person types the penny-drop reference from the company's bank; "an automatic penny-drop provider ... none is wired" (`payout.service.ts:547-565`; `dto-5d.ts:138`); new accounts wait a cooling period | [Yes][k-penny] (₹5 a check) | [Yes][g-penny] (₹15 a check; duplicate-account report) | ? | ? | [Yes][r-val] (automatic with the RazorpayX current account; manual on the wallet) |
| 70 | Failed payment: record result and pay again | **Yes**: `payroll-5d.controller.ts:63-70` payment results and upload, `:88` `payslips/:id/repay` | ? | [Partial][g49] (delete batch; people go back to pending) | [Partial][z9] (record payment; selective payment) | ? | [Yes][r50] (one-click retry link) |
| 71 | Negative net pay handling | **Yes**: recoveries within a protected net, and a negative net carried to next month (`calc.ts:420`; setting `payroll.protected_net_percent`, `runs.service.ts:1090`; carry-forward line `:814`) | [Partial][k-net] (net pay floors at 0) | [Partial][g11] (must be acknowledged) | [Yes][z-new] (employee consent, Feb 2026) | ? | [Partial][r24q] (employee skipped; "add a reimbursement") |
| 72 | Mid-year start: import past payroll and YTD | **Yes**: `api/payroll/imports.service.ts:12`, `:57`, `:95` (opening balances, Form 12B, as-paid lines); `web/imports` | [Yes][k-import] (skip months, import history, up to 7 years) | [Yes][g46] (backdated years, up to 2; cannot be undone) | [Yes][z-setup] (prior payroll import) | ? | [Yes][r29] ("Past Payroll in FY") |
| 73 | Go-live: readiness page and parallel-run comparison | **Yes**: `api/payroll/golive.service.ts:1-4` (old register uploaded and compared person by person to the rupee; sign-off by someone else); `web/go-live` | [Partial][k-setup] (4-step setup wizard) | ? | [Partial][z-setup] (8-step checklist blocks the first run) | [Partial][d1] (parallel run during an 8-12 week implementation, marketing) | [Partial][r-acct] (setup checklist) |
| 74 | Contractor / consultant pay with TDS (194C / 194J) and quarterly return | **Yes**: `api/payroll/consultants.service.ts:51` (194C, 194J(a), 194J(b)), `:831-908` Form 140 / 26Q, Form 131 / 16A (`:784`); `IN.TDS-NONSAL` (`packs/in-tax.json`); `web/consultants`, `web/consultant-tds` | [Yes][k-26q] (26Q incl. payments outside Keka) | ? | [Yes][z-new] (contractors module, Dec 2025) | ? | [Yes][r-pt] (194J only on the wallet; others need the current account) |
| 75 | Employer retirement cap (₹7.5 lakh) and employer NPS limit | **Partial**: ₹7.5 lakh cap `IN.RETIRE-CAP` (`packs/in-tax.json`; used in `tax.ts:107`). The employer NPS % limit is not set (`sec80ccd2: null` in `IN.TAXDED`); CA Q35 pending | [Yes][k-nps] (PF + NPS pooled for ₹7.5 lakh) | ? | ? | ? | [Partial][r44] (employer NPS: 14% new regime, 10% old) |
| 76 | Income-tax Act 2025 and IT Rules 2026 details (section numbers, Form 124, 8 metro HRA cities, new perquisite values) | **Partial**: s.392 and new form names yes (`IN.TDS` TY2026-27; Form No. 124 at `api/payroll/tax.service.ts:780-781`). Gaps: metro HRA is a yes/no the employee ticks (`tax.ts:55`), with no 8-city list; loan perquisite ₹20,000 (row 42); car values typed by hand (row 36) | [Partial][k-nps] (notes the 2025 Act) | [Yes][g-itr] (Form 124, 8 metros by PIN code, ₹2 lakh loans) | [Yes][z-new] (new section names, 2026 car values, ₹2 lakh loans) | ? | [Yes][r44] (s.392 codes, 2026-27 limits, 8 cities) |
| 77 | Statutory due-date calendar | **Yes**: dues for this month and the 3 before (`statutory-filings.service.ts:37`, `:310`, from `IN.CALENDAR` and `packs/in-dues.json` per state); `statutory.controller.ts:84` `home-dues`; `web/statutory` | ? | [Partial][g-cal] (payroll calendar, greytHR Pro) | ? | [Partial][d4] (checklists, marketing) | [No][r22] ("no compliance-calendar screen") |
| 78 | Payslips on WhatsApp / Slack | **No**: no WhatsApp or Slack channel in `api/notifications` or `api/payroll` | ? | ? | [Yes][z-new] (WhatsApp payslips and payroll bot) | ? | [Yes][r60] |
| 79 | Payslips in Indian languages | **Yes**: `api/documents/payslip-languages.ts:3-8` (English plus Hindi, Tamil, Telugu, Kannada) | ? | ? | ? | ? | ? |
| 80 | Bonus clawback recovered in F&F | **Partial**: joining-bonus clawback from the offer is recovered in F&F (`fnf.service.ts:316`); not for other bonuses | ? | ? | ? | ? | [Yes][r-bonus] (clawback months per bonus) |
| 81 | International worker and higher-pension PF | **Partial**: flags stored on the PF profile (`dto-5b.ts:380-387`; `structures.service.ts:604` checks higher pension needs pre-2014 membership) but the calculation does not use them yet (no use in `calc.ts` or `runs.service.ts`); CA Q32 pending | ? (ABRY only) | ? | ? | ? | ? |

## Score counts per vendor (81 rows)
| Vendor | Yes | Partial | No | ? |
|---|---|---|---|---|
| **YukthiX** | 59 | 17 | 5 | 0 |
| Keka | 55 | 16 | 2 | 8 |
| greytHR | 50 | 16 | 2 | 13 |
| Zoho Payroll | 56 | 13 | 2 | 10 |
| Darwinbox | 17 | 32 | 0 | 32 |
| RazorpayX | 40 | 22 | 4 | 15 |

Version 1 (60 rows): YukthiX 50 Yes, 7 Partial, 3 No. On the same 60 rows YukthiX is now 48 Yes, 9 Partial, 3 No (rows 36 and 42 moved down after the re-check). Competitor counts only measure what their public material shows. Darwinbox looks weak mostly because its help site is closed. Keka and Zoho now score close to us because their help was read in full; most of their "Yes" cells are on rows where we are also Yes.

## What changed from the first version
- **21 new rows (61-81)** for things the deep notes showed: vendor filing, TDS corrections, Form 16 signing method, the September 2026 PF month, EDLI ceiling, Karnataka PT, PF on actual wage, employer share in CTC, penny drop, payment retry, negative net pay, mid-year import, go-live parallel run, contractor TDS, retirement cap, IT Rules 2026 details, due-date calendar, WhatsApp payslips, payslip languages, bonus clawback, international worker PF.
- **YukthiX cells corrected after re-checking the code:**
  - Row 36 perquisites: **Yes to Partial**. Car, accommodation and ESOP values are typed in by hand; only the loan perquisite is worked out.
  - Row 42 loan perquisite: **Yes to Partial**. The 2026-27 rule set still uses the ₹20,000 exemption; three competitors use ₹2,00,000.
  - Row 32 gratuity and row 44 FBP keep Yes but now name a gap each (240/190-day rule; 2026-27 limits not preloaded).
  - Row 47: the setting label already promises password-protected PDFs, but no password is passed. Still Partial, now more urgent because the label is wrong.
  - Evidence line numbers refreshed on every row.
- **Competitor cells changed a lot**, because Keka (458 articles) and RazorpayX (all docs) were read in full this time:
  - Keka: pre-run validation, variance, Tally, audit, perquisites, notice buy-out and gratuity moved up to Yes; challan payment and vendor filing are now a documented **No**.
  - Zoho: ECR, ESI return, Form 130 and Form 138 now **Yes** (Zoho renamed both screens); EDLI still shows ₹75 in its help.
  - greytHR: Form 138, LWF, registers, penny drop, loan ₹2 lakh, IT Rules 2026 confirmed; still no payroll approval workflow found (row 14 stays ?).
  - RazorpayX: lock/reopen is now **No** (nothing can change after execution); bank file **No**; formulas Partial; TDS corrections, nil returns, LWF payment and the compliance calendar are documented gaps; vendor filing and challan payment confirmed **Yes**.
  - Darwinbox: more Partial cells from product pages instead of the API list; VPF moved from Yes to ? because nothing public shows it.
- **Source limits:** rewritten above for each vendor.

## Where YukthiX is behind
1. **Pay salaries and challans directly** (rows 50, 51): Zoho and RazorpayX pay salaries from inside the product; RazorpayX also pays TDS, PF, ESI and PT. Already decided for after launch (3242).
2. **Vendor files the returns** (row 61): RazorpayX files 24Q, ECR, ESI and PT for the customer. Nobody else does. New question 2 below.
3. **Form 16 / 130 signing** (row 63): Keka, greytHR and Zoho each ship a desktop signer for a USB DSC. Our server can check a signed PDF, but the helper that signs is not in the repo, so there is no working path to sign today. This blocks Form 130 by 15 Jun 2027.
4. **EDLI after 17 Sep 2026** (row 65): we still cap at ₹15,000 (₹75). Keka uses ₹25,000 (₹125). Our own CA sheet says we assume ₹25,000. Under-paying EDLI is a statutory short-payment.
5. **Loan perquisite ₹2 lakh** (row 42) and **IT Rules 2026 details** (row 76): greytHR, Zoho and RazorpayX already apply ₹2,00,000 and the 8 metro HRA cities. We over-tax small staff loans today.
6. **Perquisite values** (row 36): Zoho works out car perquisites from engine size and driver with 2026 values; Keka has formula perks. We take a typed annual figure.
7. **Automatic penny drop** (row 69): Keka (₹5) and greytHR (₹15) check accounts automatically. Ours is a typed reference.
8. **Minimum wage, PT and LWF coverage** (rows 23, 24, 34): still the biggest legal gaps; decided under 3241 and 3245, figures with the CA (Q39-59).
9. **Payroll in Ask YukthiX** (row 59) and **WhatsApp payslips** (row 78): Keka, greytHR, Zoho and Darwinbox all claim some payroll AI; Zoho and RazorpayX send payslips on WhatsApp.
10. **Password on payslips** (row 47): Keka, greytHR and Zoho do it. Our code is ready but not wired, and the setting label already says it is on.
11. **Zoho Books API sync** (row 53) and **a native mobile app** (row 60): unchanged from version 1.
12. **Gratuity 240/190-day rule** (row 32): Keka counts the fifth year after 240 days (6-day week) or 190 days (5-day week). We need 5 full years.

## Where YukthiX is ahead
- **TDS correction returns and nil months** (row 62): built. RazorpayX says it cannot do them; the other four say nothing.
- **Labour-code 50% wage add-back in every run** (row 7): the others give a guide or a flag; RazorpayX does not mention the labour codes.
- **Form 130 and Form 138 both built** (rows 30, 31), with 24Q kept for older quarters. Only Zoho names both; greytHR names Form 138 only.
- **Go-live parallel run compared to the rupee** (row 73): nobody else shows this in product; Darwinbox does it as an implementation service.
- **Statutory due-date calendar** (row 77) with state due dates. RazorpayX says it has none.
- **Payslips in Hindi, Tamil, Telugu and Kannada** (row 79): no competitor documents this.
- **Weekly and fortnightly pay in India** (row 18).
- **Controls**: hash-chained audit log (row 58), waivers need a reason (row 12), variance must be acknowledged (row 13), two-person reopen (row 15), negative net carried within a protected net (row 71). RazorpayX cannot reopen at all.
- **Breadth**: statutory bonus, registers, gratuity liability, VPF, flexi, contractor TDS, F&F with the 2-working-day deadline and nominee payout, and more journal formats (Tally, Zoho, SAP, Oracle). No single competitor shows all of these.
- **Against RazorpayX specifically**: LWF, any bank (file), multi-entity, approvals on every plan, journal exports, reopen, TDS corrections.

## Statutory figures to double-check
Figures that competitors state and that differ from ours. Items already on the CA sheet are marked; the others are new and should be added to the CA follow-up.

| # | Item | Ours (where) | What competitors say | Action |
|---|---|---|---|---|
| 1 | **EDLI wage ceiling from 17 Sep 2026** | ₹15,000, max ₹75 a month (`mig/202617z0000401_pf_ceiling_tn_pt`, `edliCeiling`) | Keka: ₹25,000, max ₹125. Zoho help: max ₹75 (may be stale). | CA Q29. **Also fix our own inconsistency:** the CA sheet says "we assume ₹25,000" but the code uses ₹15,000. See question 1. |
| 2 | **PF admin charges base** | 0.5% of the wage PF was paid on (capped unless PF is on actual wage), ₹500 minimum on the challan (`calc.ts:281`; `statutory-filings.service.ts:241`) | Keka: 0.5% of PF wages, **not capped**; ₹75 minimum for non-functional establishments. RazorpayX bills ₹500 separately if under 7 staff. | Add to CA Q29 follow-up. |
| 3 | **September 2026 PF** | Whole month on ₹25,000 (basic ₹30,000 gives ₹3,000) | Keka splits at 17 Sep (gives ₹2,360); RazorpayX let customers choose; greytHR lets admin start in September or October. | CA Q30 (already asked). |
| 4 | **September 2026 ECR due date** | 15 October (`IN.CALENDAR` in `in.json`, `pf_ecr` dueDay 15) | greytHR: EPFO moved the September 2026 ECR due date to **31 Oct 2026**, and says no PF arrears for September are to be paid in October. | New: check the EPFO circular; add a dated calendar override if true. |
| 5 | **Loan perquisite exemption** | ₹20,000 for TY 2026-27 (`IN.PERQ-LOAN`, `mig/202617z0000491_loan_perquisite`) | greytHR, Zoho, RazorpayX: **₹2,00,000** from 1 Apr 2026 (greytHR: checked monthly on the total of all loans). | New: confirm the IT Rules 2026 rule and publish a new rule-set version. |
| 6 | **Metro cities for HRA (old regime)** | Employee ticks "metro" yes/no (`tax.ts:55`) | greytHR and RazorpayX: **8 cities** from 2026-27 (Bengaluru, Hyderabad, Pune, Ahmedabad added); greytHR derives it from the PIN code. | New: confirm and add the city list to the tax pack. |
| 7 | **Car perquisite values from 1 Apr 2026** | Typed by HR as an annual value | Zoho: employer car up to 1600 cc with driver ₹8,000 a month (was ₹2,700), above 1600 cc ₹10,000 (was ₹3,300), and so on. | New: confirm; needed for question 6. |
| 8 | **Employer NPS limit** | CA Q35 assumes 14% of basic + DA in **both** regimes | RazorpayX: **14% new regime, 10% old regime**. | CA Q35 (already asked); point out the RazorpayX reading. |
| 9 | **Tamil Nadu PT (Greater Chennai)** | ₹180 / ₹425 / ₹930 / ₹1,025 / ₹1,250 per half-year; deducted August and January from Oct 2026 (`mig/202617z0000401`) | Keka FAQ example: ₹135 / ₹315 / ₹690 / ₹1,025 / ₹1,250 with September and March deductions (another Keka article uses ₹425 for Chennai, so its example may be an older or other local body). | CA Q42 (already asked). |
| 10 | **Gratuity: fifth year** | 5 completed years needed; above 6 months rounds up only after that (`evaluator.ts:281-293`) | Keka: the fifth year counts after 240 days (6-day week) or 190 days (5-day week). | New: ask the CA whether s.2A continuous-service days apply to the 5-year test. |
| 11 | **Kerala LWF** | Not seeded | Keka: Kerala IT & ITES scheme fixed ₹100 employee + ₹100 employer. | CA Q51 (already asked). |
| 12 | **PF wage ceiling in RazorpayX and Zoho help** | ₹25,000 | Some RazorpayX doc pages and Zoho KB pages still say ₹15,000 (their newer pages say ₹25,000). | No action for us; do not copy from those pages. |

Figures that **match** ours (no action): West Bengal PT from 1 Oct 2026 (Keka), Odisha PT stopped 1 Apr 2026 (greytHR), ESI ₹21,000 / 0.75% / 3.25% and contribution periods, EPS max ₹2,083, gratuity ₹20 lakh cap with 15/26, Karnataka PT ₹200 (₹300 in February).

## New questions for the founder
Only new gaps. Questions already decided (3241-3245) or already on the CA sheet are not repeated.

**Question 1. EDLI until the CA answers.** Our code caps EDLI at ₹15,000 (₹75 a month). Our CA sheet says we assume ₹25,000. Keka already charges up to ₹125. This is employer cost only; nothing comes off the employee's pay. What should payroll use from now until the CA replies?
- A. Keep ₹15,000 (₹75). Risk: short-paying EPFO if the CA says ₹25,000.
- B. **Move to ₹25,000 (₹125) from 17 Sep 2026 now**, keep the "to verify" flag, and let the arrears tool propose the difference for September to November. *(Recommended: matches our CA sheet and Keka; easy to undo with a new dated rule set.)*
- C. Ask the CA first and change nothing.
- This is law, not company policy, so there is no HR setting. It stays a dated rule set that we update.

**Question 2. Should our filing partner also file the returns?** Decision 3242 covers paying salaries and challans through a partner after launch. RazorpayX also files 24Q, ECR, ESI and PT returns for the customer. Nobody else does.
- A. No. We prepare the files; the customer uploads them (as Keka, greytHR, Zoho do).
- B. **Yes, with the same partner as payouts, after launch, each return type switched on separately.** *(Recommended: closes RazorpayX's main lead without building portal logins ourselves.)*
- C. Build our own portal automation. Not recommended: RazorpayX's broke twice when portals added two-step sign-in.
- Policy: default **off**; Finance turns it on per legal entity and per return (TDS, PF, ESI, PT). Portal credentials stay with the partner, never in YukthiX.

**Question 3. Automatic bank-account checks (penny drop).** Today a second person types a reference from the company's bank. Keka charges ₹5 a check, greytHR ₹15.
- A. Keep the typed reference only.
- B. Add a separate penny-drop provider now, charged per check.
- C. **Use the payout partner from decision 3242 for penny drop when it is signed; keep the typed reference until then.** *(Recommended: one partner, one contract.)*
- Policy: default **automatic when a provider is connected**; HR setting per legal entity: automatic, manual reference, or both.

**Question 4. How should Form 16 / Form 130 be signed?** The server can check a signed PDF, but the tool that signs with the company's USB DSC token is not built. Keka, greytHR and Zoho each ship a small Windows signer. Form 130 is first due by 15 Jun 2027.
- A. **Build our own Windows signing helper for the USB DSC token, before April 2027.** *(Recommended: matches all three competitors and uses the check we already built.)*
- B. Use a cloud signing service that holds the company's DSC. Quicker for users, but more cost and more trust needed.
- C. Publish unsigned and let the company sign outside, as RazorpayX does. Not recommended.
- Policy: default **USB token helper**; Finance may choose cloud signing per legal entity once it exists.

**Question 5. Payslips on WhatsApp.** Zoho and RazorpayX send payslips on WhatsApp; RazorpayX also uses Slack.
- A. No. Email link and the installable app only.
- B. **A WhatsApp message with a secure link to the payslip (no PDF in the chat), opt-in.** *(Recommended: same privacy as the email link.)*
- C. Send the PDF itself on WhatsApp.
- Policy: default **off**; HR turns it on per legal entity, and each employee must opt in.

**Question 6. Work out perquisite and flexi values from the 2026 rules?** Zoho works out car perquisites from engine size and driver with the 2026 values; RazorpayX lists the 2026-27 flexi limits (meal ₹200, gifts ₹15,000 and so on). We take a typed annual figure.
- A. Keep typed values.
- B. **Load the IT Rules 2026 tables for car, accommodation and flexi limits as dated rule sets; HR can override a value with a reason, which is audited.** *(Recommended: fewer tax errors, same pattern as the minimum-wage table in 3245.)*
- C. Load only the car table now.
- Policy: default **rule table on**; HR override per employee with a reason.

## Not checked
- Competitor "?" cells may be features behind a sign-in, especially Darwinbox.
- YukthiX rows were checked by reading the code, not by running them in the app.
- Many statutory rule sets still carry `verify: true`, waiting for the CA (review 03, A4 and D).
- The yx-ui designs were only matched by file name (`ui/pay-*.stories.tsx`) for rows 6, 18 and 29; live-versus-design was not compared here.

<!-- Keka (article ids from the public Help Center API; https://help.keka.com/hc/en-us/articles/<id>) -->
[k1]: https://help.keka.com/hc/en-us/articles/39946778678289-Creating-and-managing-salary-structures-for-a-pay-group
[k2]: https://help.keka.com/admin/knowledge/how-to-add/change-the-formula-of-a-component-in-the-salary-structure
[k3]: https://help.keka.com/hc/en-us/articles/39946663573009-Managing-salary-components
[k4]: https://help.keka.com/hc/en-us/articles/39946562093713-How-to-revise-the-salary-of-an-employee-What-is-its-impact-on-the-calculation-of-arrears
[k5]: https://help.keka.com/hc/en-us/articles/39946569378065-How-are-arrears-calculated
[k6]: https://help.keka.com/hc/en-us/articles/39946630066193
[k7]: https://help.keka.com/hc/en-us/articles/41464340017937-Labour-Codes-2025-HR-Payroll-Compliance-Guide-for-Keka-Users
[k8]: https://help.keka.com/hc/en-us/articles/39946565859473-How-to-adjust-Loss-of-Pay-LOP-of-a-single-employee-or-that-of-a-group
[k9]: https://help.keka.com/hc/en-us/articles/39946653642129-How-to-reverse-previous-month-s-LOP-for-an-employee
[k10]: https://help.keka.com/hc/en-us/articles/39946847653265
[k11]: https://help.keka.com/hc/en-us/articles/39946711756945
[k12]: https://help.keka.com/hc/en-us/articles/39946817596305
[k13]: https://help.keka.com/hc/en-us/articles/52741852769297
[k14]: https://help.keka.com/hc/en-us/articles/41388353533073-Approval-Workflow-Maker-Checker-for-Payroll-Finalisation
[k15]: https://help.keka.com/hc/en-us/articles/39946617919249
[k16]: https://help.keka.com/hc/en-us/articles/39946600687761
[k17]: https://help.keka.com/hc/en-us/articles/39946668015889-Introducing-Off-Cycle-Payroll
[k18]: https://help.keka.com/hc/en-us/articles/39946713584657
[k19]: https://help.keka.com/hc/en-us/articles/39946660432401-On-what-parameters-does-Loss-of-Pay-LOP-get-impacted
[k20]: https://help.keka.com/hc/en-us/articles/39946840106641
[k21]: https://help.keka.com/hc/en-us/articles/39946546604433-How-to-override-Provident-Fund-PF-contribution
[k22]: https://help.keka.com/hc/en-us/articles/41208072170385
[k23]: https://help.keka.com/hc/en-us/articles/39946667222161-Managing-IT-PF-LWF-Professional-Tax-and-ESI-filing-details-for-the-pay-group
[k24]: https://help.keka.com/hc/en-us/articles/45691549490193-Managing-Kerala-IT-Act-LWF-Contribution-Settings-for-a-Pay-Group
[k25]: https://help.keka.com/hc/en-us/articles/39946625948305-Managing-Income-Tax-Regime-Choices
[k26]: https://help.keka.com/hc/en-us/articles/39946668931729-How-can-an-employee-change-the-tax-regime
[k27]: https://help.keka.com/hc/en-us/articles/39946743856657-Declaring-investments-for-tax-saving
[k28]: https://help.keka.com/hc/en-us/articles/43087286925713
[k29]: https://help.keka.com/hc/en-us/articles/39946516727185-How-can-an-employee-update-their-previous-income-details
[k30]: https://help.keka.com/hc/en-us/articles/39946614310673-Managing-Form-16-for-your-employees
[k31]: https://help.keka.com/hc/en-us/articles/39946687266193-Generating-TDS-returns-Form-24Q-for-salaried-employees
[k32]: https://help.keka.com/hc/en-us/articles/47058215233425
[k33]: https://help.keka.com/hc/en-us/articles/39946718082449-Configuring-and-processing-Earned-bonus-on-Keka
[k35]: https://help.keka.com/hc/en-us/articles/45731492723217
[k36]: https://help.keka.com/hc/en-us/articles/39946757222289-Adding-and-Managing-Perks
[k37]: https://help.keka.com/hc/en-us/articles/39946616766993
[k39]: https://help.keka.com/hc/en-us/articles/39946746657681-How-to-enable-notice-period-buyout-in-the-Full-and-Final-FnF-settlement
[k40]: https://help.keka.com/hc/en-us/articles/39946742065425-Managing-loan-categories-and-loan-policies
[k41]: https://help.keka.com/hc/en-us/articles/39946779166865-Using-Advances-in-Expenses-Travel
[k42]: https://help.keka.com/hc/en-us/articles/39946742065425-Managing-loan-categories-and-loan-policies
[k43]: https://help.keka.com/hc/en-us/articles/39946864914577-Understanding-Reimbursable-Components-for-Employees
[k44]: https://help.keka.com/hc/en-us/articles/39946660095761-How-can-an-employee-claim-the-FBP-Flexible-Benefit-Plan-components
[k45]: https://help.keka.com/hc/en-us/articles/39946565811985-How-can-an-employee-download-the-payslip
[k46]: https://help.keka.com/hc/en-us/articles/39946523519377-How-to-manage-and-release-pay-slips
[k47]: https://help.keka.com/hc/en-us/articles/39946563207697-How-to-enable-disable-password-protection-in-payslips
[k48]: https://help.keka.com/hc/en-us/articles/39946710748049-Managing-Helpdesk-Tickets
[k49]: https://help.keka.com/hc/en-us/articles/39946515154577-How-to-manage-payments-and-download-bank-statements
[k52]: https://help.keka.com/hc/en-us/articles/39946663278225
[k53]: https://help.keka.com/hc/en-us/articles/39946770475153-Accounting-Integration-with-Zoho-Books
[k54]: https://help.keka.com/hc/en-us/articles/43055995694353-Quickbook-Integeration
[k55]: https://help.keka.com/hc/en-us/articles/39946777431057-How-to-Check-or-Download-the-Income-Tax-Computation-of-an-Employee
[k56]: https://help.keka.com/hc/en-us/articles/39946533242257
[k58]: https://help.keka.com/hc/en-us/articles/39946613202321
[k60]: https://help.keka.com/hc/en-us/articles/39946819443345-Managing-Finances-Made-Easy-with-Keka-Mobile-app
[k-pf]: https://help.keka.com/hc/en-us/articles/51244868250385
[k-edli]: https://help.keka.com/hc/en-us/articles/50942354157329
[k-sign]: https://help.keka.com/hc/en-us/articles/48016590740241
[k-penny]: https://help.keka.com/hc/en-us/articles/39946667920017
[k-net]: https://help.keka.com/hc/en-us/articles/39946687979153
[k-import]: https://help.keka.com/hc/en-us/articles/39946621806481
[k-setup]: https://help.keka.com/hc/en-us/articles/39946782076177
[k-26q]: https://help.keka.com/hc/en-us/articles/41860787164433
[k-nps]: https://help.keka.com/hc/en-us/articles/50940380166417
[k-mkt]: https://www.keka.com/payroll-software
<!-- greytHR (https://www.greythr.com/help-admin/...) -->
[g1]: https://www.greythr.com/help-admin/payroll/manage-employee-salary-structure/
[g3]: https://www.greythr.com/help-admin/payroll-settings/create-edit-pay-item-group/
[g5]: https://www.greythr.com/help-admin/payroll/calculate-process-employee-arrears/
[g7]: https://www.greythr.com/help-admin/statutory-compliance-reports/code-on-wages-2019-guide/
[g8]: https://www.greythr.com/help-admin/payroll/manage-employee-lop-days/
[g10]: https://www.greythr.com/help-admin/payroll/view-download-overtime-register/
[g11]: https://www.greythr.com/help-admin/payroll/supplementary-payroll-greythr/
[g12]: https://www.greythr.com/help-admin/payroll-reports/payroll-reports/
[g12ba]: https://www.greythr.com/help-admin/payroll-settings/map-form-12ba-components/
[g13]: https://www.greythr.com/help-admin/payroll/payroll-difference-report-guide/
[g15]: https://www.greythr.com/help-admin/payroll/lock-payroll-release-payslips/
[g16]: https://www.greythr.com/help-admin/payroll/hold-employee-salary-payout/
[g20]: https://www.greythr.com/help-admin/statutory-compliance-reports/generate-statutory-compliance-reports/
[g21]: https://www.greythr.com/help-admin/request-hub-use-cases/vpf-deduction-request-guide/
[g23]: https://www.greythr.com/help-admin/payroll-settings/map-professional-tax-location/
[g24]: https://www.greythr.com/help-admin/payroll-settings/view-lwf-policies-admin/
[g25]: https://www.greythr.com/help-admin/payroll/view-edit-income-tax-components/
[g26]: https://www.greythr.com/help-admin/payroll/manage-it-declarations/
[g28]: https://www.greythr.com/help-admin/payroll/manage-poi-submissions-admin/
[g30]: https://www.greythr.com/help-admin/payroll/generate-form-16-greythr/
[g31]: https://www.greythr.com/help-admin/payroll/generate-form-24q-guide/
[g37]: https://www.greythr.com/help-admin/payroll/employee-final-settlement-process/
[g40]: https://www.greythr.com/help-admin/payroll/manage-employee-loans/
[g41]: https://www.greythr.com/help-admin/greythr-integrations/advance-salary-apps-greythr
[g43]: https://www.greythr.com/help-admin/payroll/claim-reimbursement-employee/
[g44]: https://www.greythr.com/help-admin/payroll/create-release-fbp-plan/
[g45]: https://www.greythr.com/help-admin/payroll/generate-send-employee-payslips/
[g46]: https://www.greythr.com/help-admin/payroll-settings/customize-payroll-preferences/
[g48]: https://www.greythr.com/help-ess-web/quick-help/create-view-helpdesk-tickets
[g49]: https://www.greythr.com/help-admin/payroll/manage-employee-salary-transfer/
[g50]: https://www.greythr.com/help-admin/payroll/hsbc-paynow-salary-dispersion/
[g52]: https://www.greythr.com/help-admin/greythr-integrations/automate-payroll-jv-sync-tally/
[g53]: https://www.greythr.com/help-admin/greythr-integrations/greythr-zoho-books-integration
[g57]: https://www.greythr.com/help-admin/reports/create-custom-reports-query-builder/
[g59]: https://www.greythr.com/help-admin/greythr-navos/navos-ai-assistant-greythr/
[g60]: https://www.greythr.com/help-ess-mobile/salary-updates
[g-pf]: https://www.greythr.com/help-admin/payroll/epf-wage-ceiling-increase/
[g-itr]: https://www.greythr.com/help-admin/payroll/it-rules-2026-key-changes/
[g-penny]: https://www.greythr.com/help-admin/payroll/verify-employee-bank-accounts/
[g-remit]: https://www.greythr.com/help-admin/payroll/record-remittance-details/
[g-pt]: https://www.greythr.com/help-admin/payroll-settings/update-professional-tax-slabs/
[g-file]: https://www.greythr.com/help-admin/payroll-settings/add-edit-filing-location/
[g-xero]: https://www.greythr.com/help-admin/greythr-integrations/xero-payroll-integration/
[g-cal]: https://www.greythr.com/help-admin/greythr-pro/setup-track-payroll-calendar/
<!-- Zoho Payroll -->
[z1]: https://www.zoho.com/in/payroll/help/employer/settings/set-salary-templates.html
[z2]: https://www.zoho.com/in/payroll/help/employer/settings/set-salary-components.html
[z4]: https://www.zoho.com/in/payroll/help/employer/approvals/salary-revision.html
[z5]: https://www.zoho.com/in/payroll/kb/employer/approvals/arrear-component.html
[z7]: https://www.zoho.com/in/payroll/help/employer/settings/set-statutory-components.html
[z8]: https://www.zoho.com/in/payroll/kb/employer/pay-runs/import-payable-days.html
[z9]: https://www.zoho.com/in/payroll/help/employer/pay-runs/
[z12]: https://www.zoho.com/in/payroll/help/employer/settings/validation-rules.html
[z13]: https://www.zoho.com/in/payroll/kb/employer/pay-runs/comparison-report.html
[z16]: https://www.zoho.com/in/payroll/help/employer/pay-runs/salary-withhold.html
[z16a]: https://www.zoho.com/in/payroll/help/employer/approvals/
[z17]: https://www.zoho.com/in/payroll/help/employer/reports/
[z21]: https://www.zoho.com/in/payroll/kb/employer/general/how-to-add-vpf.html
[z23]: https://www.zoho.com/in/payroll/kb/employer/settings/configure-professional-tax.html
[z24]: https://www.zoho.com/in/payroll/kb/employer/settings/enable-labour-welfare-fund.html
[z25]: https://www.zoho.com/in/payroll/kb/employer/proof-of-investments/payroll-support-new-tax-regime.html
[z26]: https://www.zoho.com/in/payroll/help/employer/poi.html
[z28]: https://www.zoho.com/in/payroll/help/employer/poi.html
[z30]: https://www.zoho.com/in/payroll/help/employer/taxes-and-forms/form-16.html
[z31]: https://www.zoho.com/in/payroll/help/employer/taxes-and-forms/form-24q.html
[z33]: https://www.zoho.com/in/payroll/kb/employer/settings/enable-statutory-bonus.html
[z36]: https://www.zoho.com/in/payroll/help/vehicle-perquisite.html
[z37]: https://www.zoho.com/in/payroll/help/employer/employees/employee-exits.html
[z40]: https://www.zoho.com/in/payroll/help/employer/loans/
[z41]: https://www.zoho.com/in/payroll/kb/employer/loans/does-zoho-payroll-handle-loans.html
[z43]: https://www.zoho.com/in/payroll/help/employee/portal-reimbursements.html
[z44]: https://www.zoho.com/in/payroll/help/employee/portal-fbp.html
[z45]: https://www.zoho.com/in/payroll/help/employer/settings/set-payslip-template.html
[z46]: https://www.zoho.com/in/payroll/kb/employer/pay-runs/how-to-download-email-payslips.html
[z50]: https://www.zoho.com/in/payroll/help/employer/direct-deposit/direct-deposit-icici.html
[z53]: https://www.zoho.com/in/payroll/help/employer/integrations/integrations-books.html
[z58]: https://www.zoho.com/in/payroll/help/employer/reports/activity-logs.html
[z60]: https://www.zoho.com/in/payroll/kb/employee/employee-portal/can-employees-access-portal-mobile.html
[z-new]: https://www.zoho.com/in/payroll/whats-new/
[z-sign]: https://www.zoho.com/in/payroll/help/employer/taxes-and-forms/signer.html
[z-setup]: https://www.zoho.com/in/payroll/help/employer/employees/other-actions.html
<!-- Darwinbox (product pages and press; help site needs a sign-in) -->
[d1]: https://darwinbox.com/products/payroll/payroll-for-india
[d2]: https://explore.darwinbox.com/lp/payroll-management-software
[d3]: https://darwinbox.com/innovations/mobile-hrms
[d4]: https://darwinbox.com/blog/revolutionize-payroll-management-darwinbox-river-framework-apac-india
[d5]: https://darwinbox.com/products/travel-and-expense
<!-- RazorpayX Payroll (https://razorpay.com/docs/payroll/...) -->
[r1]: https://razorpay.com/docs/payroll/multiple-salary-structure/
[r3]: https://razorpay.com/docs/payroll/component-library/
[r4]: https://razorpay.com/docs/payroll/salary/
[r5]: https://razorpay.com/docs/payroll/run-payroll/
[r9]: https://razorpay.com/docs/payroll/leaves/
[r10]: https://razorpay.com/docs/payroll/overtime-pay/
[r11]: https://razorpay.com/docs/payroll/bulk-one-time-payment/
[r14]: https://razorpay.com/docs/payroll/approval-workflow/
[r20]: https://razorpay.com/docs/payroll/provident-fund/
[r22]: https://razorpay.com/docs/payroll/statutory-compliance/
[r23]: https://razorpay.com/docs/payroll/professional-tax/
[r24q]: https://razorpay.com/docs/payroll/tds/form-24Q/
[r25]: https://razorpay.com/docs/payroll/tds/
[r27]: https://razorpay.com/docs/payroll/employees/declarations/
[r28]: https://razorpay.com/docs/payroll/tax-verifications/
[r29]: https://razorpay.com/docs/payroll/exceptional-cases/
[r32]: https://razorpay.com/docs/payroll/resignation/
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
[r-val]: https://razorpay.com/docs/payroll/employee-bank-account-validation/
[r-blog]: https://razorpay.com/payroll/epfo-wage-ceiling-is-now-₹25000-what-employers-need-to-know
[r-pt]: https://razorpay.com/docs/payroll/part-time-employees/
[r-bonus]: https://razorpay.com/docs/payroll/bonus/
[r-int]: https://razorpay.com/docs/payroll/integrations/
[r-acct]: https://razorpay.com/docs/payroll/account/
