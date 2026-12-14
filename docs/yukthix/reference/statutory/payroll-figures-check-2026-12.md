# Payroll figures check, 14 Dec 2026

Checked by: research agent, 14 Dec 2026. Scope: the 9 items in `docs/yukthix/review/payroll-feature-matrix.md` ("Statutory figures to double-check") and CA checklist items 46, 55, 60, 4 in `india-state-rules-2026-27.md`.

## How to read this

- **Official** means a government site (epfo/epfindia, labour.gov.in, pib.gov.in, incometaxindia.gov.in, egazette, a state or city body).
- **Today the official sites could not be read by the tool.** epfo.gov.in returned server errors (HTTP 500); pib.gov.in, labour.gov.in and incometaxindia.gov.in refused automated reads (HTTP 403); the official PDFs that did load came back as compressed binary that the tool could not turn into text. So for every item the official document is **located (URL given) but not read**. The answers below come from search snippets of the official pages plus several independent law-firm / Big-4 notes that quote them. Competitor help pages were used only as leads.
- Because of that, nothing here is rated **High**. Where three or more independent professional sources agree with each other and with the official search snippet, the rating is **Medium**, and a ready fix is given so it can be applied as soon as someone reads the official text (or the CA ticks it).
- Note: the fetch tool saved three PDFs it could not read to its own session folder (`...\tool-results\webfetch-*.pdf`). They were not opened or used.

## Summary table

| # | Item | Ours now | Official answer (best evidence) | Confidence | Verdict |
|---|---|---|---|---|---|
| 1a | EDLI wage ceiling from 17 Sep 2026 | 15,000 (max 75) | 25,000 (max 125) | Medium | **DIFFERENT** |
| 1b | EPF admin charges base | 0.5% of the wage PF was paid on; 500 minimum | 0.5% of the wage PF is paid on (125 at 25,000); minimum 500, or 75 when no contributing member | Medium | **SAME** (75 minimum not modelled) |
| 2 | Loan perquisite exemption from 1 Apr 2026 | 20,000 | 2,00,000 | Medium | **DIFFERENT** |
| 3 | September 2026 PF | Whole month on 25,000 | Split: 1–16 Sep on 15,000, 17–30 Sep on 25,000, pro rata by days, one ECR | Medium | **DIFFERENT** |
| 4 | September 2026 ECR due date | 15 Oct 2026 | 31 Oct 2026 (EPFO circular of 13 Oct 2026, September 2026 only) | Medium | **DIFFERENT** |
| 5 | HRA 50% cities (old regime) | Employee ticks "metro" yes/no | 8 cities: Delhi, Mumbai, Kolkata, Chennai + Bengaluru, Hyderabad, Pune, Ahmedabad | Medium | **DIFFERENT** (no city list) |
| 6 | Car perquisite values from 1 Apr 2026 | Typed by HR as a yearly value | New monthly values (table below) | Medium | **NOT IN CODE** (no table to compare; HR may type old values) |
| 7 | Employer NPS deduction limit | No cap in code (`sec80ccd2: null`); CA Q35 assumes 14% both regimes | Old regime: 10% of salary (basic + DA) for private employers, 14% for government. New regime: 14% | Medium | **DIFFERENT** |
| 8 | Tamil Nadu PT (Greater Chennai) | 180 / 425 / 930 / 1,025 / 1,250 per half-year; Aug and Jan | Same slabs (GCC notification of 20 Jan 2025, from II half 2024-25); Aug/Jan deduction (GCC notice 4 Aug 2026) | Medium | **SAME** |
| 9 | Gratuity: fifth year after 240/190 days | 5 full years needed | No statute text says so; High Court rulings (e.g. Madras HC) say 240 days in the fifth year count as a year under s.2A. Not settled by the Supreme Court | Low | **NOT FOUND** (official) – CA call |

## Item by item

### 1a. EDLI wage ceiling after 17 Sep 2026

- **Ours:** `IN.PF` 2026-v2 (valid from 2026-09-17), `"edliCeiling":"15000"`, so EDLI max 75 a month. Migration `apps/api/prisma/migrations/202617z0000401_pf_ceiling_tn_pt/migration.sql`. Golden cases in the same file expect `"edli":"75"` for basic 30,000. `in.json` lines 22 and 108 also hold 15000 (older versions, fine).
- **Official:** S.O. 5109(E) dated 17 Sep 2026 (Code on Social Security 2020) raised the wage ceiling from 15,000 to 25,000. EPFO's FAQ on the revised ceiling (Q2) says the revised ceiling applies to EPF, EPS **and EDLI**, and its worked example at 25,000 shows EDLI 0.5% = 125.
  - Located, not read: EPFO FAQs (copy) https://www.staffnews.in/wp-content/uploads/2026/10/EPFO_Wage_Ceiling_FAQs.pdf ; PIB releases PRID 2313829, 2314111, 2313790 (e.g. https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314111); Ministry release https://www.labour.gov.in/static/uploads/2026/09/4f607a88c5342aeb980c6b999997caab.pdf
  - Agreeing professional notes: KPMG Flash News on EPFO FAQs (https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2026/09/KPMG-Flash-News-FAQs-on-EPFO-Wage-Ceiling-Limit.pdf), Khaitan & Co Ergo 22 Sep 2026 (ceiling applies to EPF, EPS and EDLI contributions), SCC Online 19 Sep 2026.
  - The EDLI benefit maximum stays 7 lakh (FAQ); only the contribution base changes.
- **Confidence:** Medium. **Verdict:** DIFFERENT.
- **Fix (ready):** new rule set `IN.PF` version `2026-v3`, `valid_from` **2026-09-17**, same values as 2026-v2 except `"edliCeiling":"25000"`; source cites S.O. 5109(E) and the EPFO wage-ceiling FAQ Q2; close 2026-v2 or let 2026-v3 replace it per the usual version rule. Golden case: basic 30,000 → `"edli":"125"`; basic 20,000 → `"edli":"100"`. Then run the arrears tool for Sep–Nov 2026 (employer cost only). This is founder Question 1, option B.

### 1b. EPF admin charges base

- **Ours:** `adminRate 0.005` of the wage PF was paid on (capped unless PF is on actual wage), `adminMinimum 500` (`calc.ts:281`, `statutory-filings.service.ts:241`).
- **Official:** EPFO FAQ example at 25,000: admin charges 0.5% = 125, i.e. on the PF wage; minimum 500 a month per establishment with at least one contributing member, 75 for a wage month with no contributing member. (EPFO rate notification of 2018 reducing admin charges to 0.5% is the base; not re-read today.)
- **Confidence:** Medium. **Verdict:** SAME. Keka's "not capped" reading only matches when PF itself is paid on the actual wage, which we already handle.
- **Small gap:** the 75 minimum for a month with no contributing member is not modelled. Optional: add `"adminMinimumNoMember":"75"` in the next `IN.PF` version.

### 2. Loan perquisite exemption (Income-tax Rules 2026)

- **Ours:** `IN.PERQ-LOAN` TY2026-27 (valid 2026-04-01 to 2027-03-31), `"exemptAggregate":"20000"`, migration `202617z0000491_loan_perquisite`; golden case "Loans totalling 20,000 (the limit): exempt". The source text also cites "Rule 3(7)(i)", which is the **1962** rule number.
- **Official:** Income-tax Rules, 2026, Notification No. 22/2026, G.S.R. 198(E) dated 20 Mar 2026, in force 1 Apr 2026. Perquisite valuation is Rule 15 (loan in Rule 15(5)(a), Table IV per secondary notes); no taxable value where the aggregate of such loans does not exceed **2,00,000**; loans for medical treatment of diseases in Rule 18 stay exempt.
  - Located, not read: https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/En-Notified-IT-Rules-2026-20-03-2026.pdf ; https://www.incometaxindia.gov.in/w/notification-no.-22/2026-f.-no.-370142/41/2025-tpl-/-g.s.r.-198-e-
  - Agreeing professional notes: KPMG GMS Flash Alert 2026-081 (limit INR 200,000, up from 20,000), Khaitan & Co Ergo 27 Feb 2026, KPMG 2026-051.
- **Confidence:** Medium (high agreement, official text not read). **Verdict:** DIFFERENT.
- **Fix (ready):** published versions never change, so add `IN.PERQ-LOAN` version `TY2026-27-v2`, `valid_from` **2026-04-01**, `valid_to` 2027-03-31, `"exemptAggregate":"200000"`, rest unchanged; source "Income-tax Rules 2026 (G.S.R. 198(E), 20 Mar 2026) Rule 15(5), Table IV; medical loans Rule 18" (CA to confirm the sub-rule number). Replace the golden case with "Loans totalling 2,00,000: exempt" and add "Loans totalling 2,00,001: taxed". Re-run TDS for Apr–Dec (this lowers tax, so it is a refund-side correction).

### 3. September 2026 PF

- **Ours:** whole month on the 25,000 ceiling (basic 30,000 → employee 3,000).
- **Official:** EPFO guidance on the revised ceiling (FAQ and the ECR circular of 13 Oct 2026, both reported): one ECR for September, but contributions worked in two parts: 1–16 September on the old 15,000 ceiling, 17–30 September on the 25,000 ceiling, wages and ceilings pro rata by days. Example: basic 30,000 → 12% × (15,000×16/30 + 25,000×14/30) = 12% × 19,666.67 = **2,360**. Example for 20,000: 17–30 Sep wage 20,000×14/30 = 9,333.33, EDLI and admin 46.67 each.
  - Located, not read: EPFO circular dated 13 Oct 2026 (reported number Compliance/AnnAcPlan/2022-23/RationalizationofECR-Part(1)/e-704368); EPFO FAQ above.
  - Agreeing notes: KPMG FAQ flash (15,000 for 1–16 Sep, 25,000 from 17 Sep), PSU Connect, SCC Online 15 Oct 2026, Deccan Herald.
- **Confidence:** Medium. **Verdict:** DIFFERENT (we over-deduct September for people above 15,000).
- **Fix (not just a value):** the PF calculator needs a split-month mode for September 2026: two segments (1–16 at 15,000 ceiling, 17–30 at 25,000 ceiling), wage and ceiling pro rata by calendar days. Our `IN.PF` 2026-v1 / 2026-v2 already split at 2026-09-17, so this may only need the segment logic to apply both rule sets in one month. Then correct September via the arrears tool (employee refund of the excess or adjust in a later month, per CA Q30). Keep CA Q30 open for how to return the excess.

### 4. September 2026 ECR due date

- **Ours:** `IN.CALENDAR` (IN) in `apps/api/src/statutory/packs/in.json` around line 2818: `pf_ecr` dueDay 15, monthOffset 1; golden case "2026-09 → 2026-10-15".
- **Official:** EPFO circular dated 13 Oct 2026, under para 28(3) EPF Scheme 1952: September 2026 ECR and payment due **31 Oct 2026**, for that wage month only; October 2026 still due 15 Nov 2026.
  - Located, not read: EPFO circulars page https://www.epfo.gov.in/site_en/circulars.php (HTTP 500 today).
  - Agreeing notes: SCC Online 15 Oct 2026, Deccan Herald, People Matters, TeamLease RegTech, SGCMS.
- **Confidence:** Medium. **Verdict:** DIFFERENT.
- **Fix (ready):** a dated override, not a change to the standing rule: new `IN.CALENDAR` (IN) version with an exception `{"key":"pf_ecr","month":"2026-09","due":"2026-10-31"}` (if the calendar supports exceptions; otherwise add that support), valid_from 2026-09-01. Golden case 2026-09 → 2026-10-31; 2026-10 → 2026-11-15. Matters now for late-payment interest/damages on September: nothing paid by 31 Oct counts as late.

### 5. Metro cities for HRA 50%

- **Ours:** `IN.TAXDED` TY2026-27 in `apps/api/src/statutory/packs/in-tax.json`: `hra.metroPercent 0.5`, `otherPercent 0.4`; the employee ticks "metro" (`tax.ts`, `tax.service.ts`), no city list.
- **Official:** Income-tax Rules 2026 (G.S.R. 198(E)) HRA rule adds **Ahmedabad, Bengaluru, Hyderabad and Pune** to the 50% list, so 8 cities with Delhi, Mumbai, Kolkata, Chennai. Official PDF located, not read (URL in item 2).
  - Agreeing notes: KPMG Flash Alert 2026-081, Khaitan Ergo, CA Alley summary.
- **Confidence:** Medium. **Verdict:** DIFFERENT (rate is right; we have no city list, so an employee in Pune who leaves "metro" unticked gets 40%).
- **Fix (ready once confirmed):** new `IN.TAXDED` version `TY2026-27-v2`, valid_from 2026-04-01, add `"hra":{"metroPercent":"0.5","otherPercent":"0.4","rentOverBasic":"0.1","metroCities":["Delhi","Mumbai","Kolkata","Chennai","Bengaluru","Hyderabad","Pune","Ahmedabad"]}`; keep FY2025-26 at the 4 cities. The "metro" tick should then be derived from the rented-house city (or checked against it). Code change, not just data.

### 6. Car perquisite values from 1 Apr 2026

- **Ours:** HR types a yearly value per perquisite (`dto-5e.ts`, kind `car`); no rule table.
- **Official:** Income-tax Rules 2026, Rule 15 car table (official PDF located, not read). As reported by KPMG Flash Alert 2026-081, per month:

| Case | Up to 1.6 litre or electric | Above 1.6 litre | Chauffeur |
|---|---|---|---|
| Employer car, used for work and private, employer pays running costs | 5,000 | 7,000 | + 3,000 |
| Employee's own car, employer pays running costs | 5,000 | 7,000 | + 3,000 |
| Employer car, employee pays private running costs | 2,000 | 3,000 | + 3,000 |

  This matches the lead (8,000 with driver up to 1.6 litre = 5,000 + 3,000; 10,000 above 1.6 litre). Old values were 1,800 / 2,400 + 900.
- **Confidence:** Medium. **Verdict:** NOT IN CODE. No wrong value in code, but HR may still type old values.
- **Fix (suggested):** add these as a rule set (e.g. `IN.PERQ-CAR` TY2026-27, valid_from 2026-04-01, verify true) and offer them as the default in the car perquisite form. Feature, so founder decides.

### 7. Employer NPS deduction limit

- **Ours:** `IN.TAXDED` TY2026-27 `"sec80ccd2": null` (no cap), `newRegimeKeys ["sec80ccd2"]`; `calc.ts:404` sums declared NPS into the 7.5 lakh retire cap (`IN.RETIRE-CAP`). CA Q35/item 60 assumes 14% in both regimes.
- **Official:** Income-tax Act 2025 **s.124(1)**: employer contribution deductible up to **14%** of salary where the employer is the Central or State Government, **10%** for any other employer; "salary" = basic + DA (if terms say so). The new regime (**s.202**, formerly s.115BAC) allows this deduction at **14%** for all employers (carried from the Finance (No. 2) Act 2024 change). Located, not read: https://www.incometaxindia.gov.in/w/section-124-98 , https://www.incometaxindia.gov.in/w/section-202-78 (HTTP 403 today; the s.124 wording came from the search snippet of the official page).
- **Confidence:** Medium (s.124 10/14 wording seen in the official-page snippet; the s.202 14% for private employers not seen in official text).
- **Verdict:** DIFFERENT. Our code allows any amount; the CA question's "14% both regimes" is wrong for the old regime with a private employer.
- **Fix (ready once CA confirms):** new `IN.TAXDED` version (same `TY2026-27-v2` as item 5), valid_from 2026-04-01, replace `sec80ccd2: null` with a percent cap: `"sec80ccd2Pct":{"old":{"govt":"0.14","other":"0.10"},"new":"0.14"}` of basic + DA; needs a small evaluator change (cap is a percent of salary, not a fixed amount). Update CA item 60 wording.

### 8. Tamil Nadu PT (Greater Chennai)

- **Ours:** `IN.PT` IN-TN 2026-v2 (valid from 2026-10-01): 0 up to 21,000; 180; 425; 930; 1,025; 1,250 per half-year; deduct months August and January (migration `202617z0000401`).
- **Official:** Greater Chennai Corporation notification R.D.(HQ).C.No.PT/SPL/2024 dated 20 Jan 2025 (from the second half of 2024-25): 21,001–30,000 = 180; 30,001–45,000 = 425 (was 315); 45,001–60,000 = 930 (was 690); 60,001–75,000 = 1,025; above 75,000 = 1,250. Aug/Jan deduction: GCC press release R.D. PT C.No/3555/2026 dated 4 Aug 2026 (already cited in our source). Not read from chennaicorporation.gov.in today; text reported by DT Next, Ascent HR, Akrivia.
- Keka's 135 / 315 / 690 example is the **old** (pre-Oct 2024) Chennai table; ignore it.
- **Confidence:** Medium. **Verdict:** SAME. CA item 4 (January remittance date, other TN local bodies) stays open.

### 9. Gratuity: does the fifth year count after 240 / 190 days?

- **Ours:** `gratuityDue` in `apps/api/src/statutory/evaluator.ts` (about lines 275–295): needs `completed >= minYears` (5 full years); a part year over 6 months rounds up only for the amount.
- **Official:** Payment of Gratuity Act 1972 s.2A (now Code on Social Security 2020, Chapter V) deems a year of continuous service when the employee worked 240 days (190 in a mine or an establishment working under 6 days a week). The statute does not say in plain words that this applies to the fifth year of the 5-year test. Courts are split in tone: Madras High Court (and reportedly Kerala HC) held that 240 days in the fifth year completes 5 years; the Supreme Court has not squarely decided it (its 2018 ruling, https://api.sci.gov.in/supremecourt/2007/33226/33226_2007_Judgement_02-Nov-2018.pdf, counts 240 days year by year, not this exact point). No circular from labour.gov.in found.
- **Confidence:** Low. **Verdict:** NOT FOUND (no official basis in statute text or a government circular).
- **Suggestion:** CA decision. If adopted, make it a company policy-style setting only if the CA says the law allows a choice; otherwise a dated rule value `fifthYearDays: 240 / 190` in `IN.SS-CODE`. Do not change until the CA answers.

## What needs fixing (in order)

1. **EDLI ceiling 25,000 from 17 Sep 2026** – `IN.PF` 2026-v3, `edliCeiling 25000`, valid_from 2026-09-17; arrears for Sep–Nov. (Founder Question 1 option B.)
2. **September 2026 PF split by days** at 17 Sep (both ceilings pro rata) – calculator change; correct September via arrears. (CA Q30.)
3. **September 2026 ECR due 31 Oct 2026** – dated calendar exception.
4. **Loan perquisite limit 2,00,000** – `IN.PERQ-LOAN` TY2026-27-v2, valid_from 2026-04-01; fix rule citation to IT Rules 2026 Rule 15.
5. **Employer NPS cap** – 10% (private, old regime) / 14% (govt, or new regime) of basic + DA; `IN.TAXDED` TY2026-27-v2. Correct CA item 60.
6. **HRA 8 metro cities** – city list in `IN.TAXDED` TY2026-27-v2 and derive "metro" from the city.
7. **Car perquisite table** – optional new rule set and form default.
8. Gratuity fifth year – wait for the CA.

All Medium items should be confirmed by reading the official text (EPFO FAQ and 13 Oct 2026 circular; IT Rules 2026 G.S.R. 198(E)) or by the CA before the version is published with `verify: false`. They can be published now with `verify: true` if the founder accepts the risk, as with item 1.
