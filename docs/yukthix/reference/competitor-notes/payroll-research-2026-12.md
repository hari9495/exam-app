# Payroll & Statutory: competitor and Indian-law research (14 Dec 2026)

Purpose: input for the functional review of the YukthiX Payroll & Statutory module.
Method: web search and public pages only. No sign-ups, logins or forms.

**Read this first: limits on what this note can prove**
- Several official sites refused automated fetches (labour.gov.in, indiacode.nic.in, epfindia, moneylife). Where the official text could not be opened, the figure comes from search summaries of official notices, law-firm alerts (Khaitan, Nishith Desai, KPMG, DLA Piper, BDO) or PRS. Each figure has a confidence level:
  - **High**: statute or official notice, confirmed by 2 or more independent sources.
  - **Medium**: consistent secondary sources, official text not opened.
  - **Low**: sources conflict, or only one blog or vendor page says it.
- Before any figure goes into a rate table in code, open the gazette or state notice it points to. This applies above all to PT and LWF, which state notices revise often.
- Competitor details come from vendor marketing and help pages and from review sites. Vendors' claims about what they cover were not tested.

---

## Part A: competitors

### A.1 Feature matrix (public evidence only)

| Area | Keka | greytHR | Zoho Payroll | Darwinbox | RazorpayX Payroll |
|---|---|---|---|---|---|
| Salary structures | Templates, CTC breakup, flexi plans | Salary templates, CTC | Salary templates, components, FBP | Configurable structures, flexi benefits (enterprise) | Simple CTC templates |
| Pay run flow | 6-step guided run with sub-steps; pre-run validation ([help](https://help.keka.com/hc/en-us/articles/39946563404561-Running-payroll-on-Keka)) | Monthly run, lock, release | Draft, approve, pay; LOP summary | Run with pre-processing anomaly checks (claimed) | "One-click" run plus auto payouts |
| Arrears | Auto: past-dated revisions, salary holds, LOP reversals ([help](https://help.keka.com/hc/en-us/sections/42169886779409-Run-Payroll)) | Yes | Yes (revision arrears) | Yes (not verified) | Basic |
| F&F | In run: exited-employee list, Approved to Finalized; notice pay, encashment, gratuity, recoveries ([keka](https://www.keka.com/payroll-processing)) | Yes | Yes | Off-cycle and F&F ([hrstacks](https://www.hrstacks.com/product/darwinbox/)) | Yes |
| Loans and advances | Loan sync with EMI deduction; early settlement and F&F closure ([keka](https://keka.com/employee-loans-salary-advances)) | Yes | Yes | Yes | Salary advance |
| Reimbursements | In-run or off-cycle; "pay outside Keka" | Yes | Via Zoho Expense integration | Yes (OCR on bills, older press) | Yes |
| Declarations and proofs | Yes (IT declaration, proof window) | Yes | Yes | Yes | Yes; 80C pages ([razorpay](https://razorpay.com/payroll/?r=80-80c)) |
| PF ECR / ESI / PT / LWF | Validated pre-run (claimed) | PF ECR, ESI challans, PT, LWF ([greytHR](https://www.greythr.com/in/features/statutory-compliances/)) | ECR, ESI upload file, PT, LWF ([zoho checklist](https://www.zoho.com/in/payroll/academy/payroll-operations/14-point-checklist-choose-payroll-software-2026.html)) | PF, ESIC, PT, TDS | **Files and pays** TDS, PF, PT, ESIC; challans on dashboard ([razorpay](https://razorpay.com/payroll/?r=compliance)) |
| TDS 24Q (Form 138) / Form 16 (Form 130) | Yes | Yes | 24Q, Form 16/16A (Form 130) ([zoho](https://www.zoho.com/in/payroll/pricing-comparison)) | Yes | 24Q/26Q challans and returns |
| Bank payouts | Bank file plus payouts (India specifics not public) | Bank-format transfer files; **not linked to the bank**. A failed batch must be deleted and rebuilt ([help](https://www.greythr.com/help-admin/payroll/manage-employee-salary-transfer/)) | Direct deposit: ICICI, YES, HSBC; Axis early access (Sep 2026) ([zoho](https://www.zoho.com/in/payroll/payroll-software-for-enterprises/)) | Bank files and integrations (40+ prebuilt) | **Native**: pays salaries from a RazorpayX current account (its main selling point) |
| Accounting | "Third-party accounting apps" ([pricing](https://keka.com/pricing)) | Tally-format journal vouchers (plan-dependent) | Auto journal to Zoho Books | ERP connectors | Tally/Zoho exports (not verified) |
| Self-service | Strong web and mobile ESS | ESS portal and app (reviewers say the Android app is weak) | ESS portal and app | Strong mobile ESS, chat assistant | Employee portal |
| AI | Flags wrong hours, missing deductions and outliers before the run ([keka](https://www.keka.com/payroll-processing)) | "AI-powered" marketing; Navos AI add-on (GetApp) | Limited (Zia in suite) | "Sense" assistant; anomaly detection on inputs; "Cortex" AI layer (Aug 2026, unverified) | Little |
| Price signal | Per-employee tiers | Free/low tiers for SMEs | Free up to 10 employees; about ₹40/employee/month (third-party figure) | Enterprise, quote only | Prime ₹3,499/month for 20 employees + GST ([pricing](https://razorpay.com/payroll//pricing)) |

### A.2 Strengths worth matching
- **Keka**: the most complete in-run handling. Arrears, holds, F&F and loans all appear as tiles in a single run, with pre-run checks. Loans are tied to F&F closure.
- **greytHR**: an Indian compliance reputation built over many years, with many state PT/LWF rules and statutory registers. Cheap for SMEs.
- **Zoho Payroll**: real direct-deposit bank integrations, automatic Zoho Books journals, and well-written help content on statute. Its academy is already publishing on the Income-tax Act 2025 and the change from Form 16 to Form 130.
- **RazorpayX**: money movement and statutory payments in one place. It pays TDS, PF, ESI and PT challans rather than only producing files. This is its strongest point.
- **Darwinbox**: mobile and chat ESS at enterprise scale, anomaly detection and multi-country payroll.

### A.3 What Indian SMEs complain about (review sites)
- **Support during payroll week** (Keka; G2 shows about 145 "slow support" mentions, and Capterra India rates Keka's support 3.9/5): replies are slowest exactly at month end ([capterra.in](https://www.capterra.in/reviews/149253/keka), [G2](https://www.g2.com/products/keka/reviews)).
- **Customisation and usability** (Keka: G2 tags "lack of customization" about 68 times and "not user-friendly" about 67).
- **Gaps, integrations, reports, mobile app** (greytHR: G2 tags "missing features" about 65 times and "integration issues" about 39; reviewers call report building clumsy and the interface dated) ([G2](https://www.g2.com/products/greythr), [Capterra](https://www.capterra.com/p/150850/greytHR/reviews/)).
- **Bank file round trips** (greytHR): no bank link. A failed transfer means deleting the batch and rebuilding it.
- **Darwinbox**: one 2026 reviewer calls payroll "a mess". Expensive and heavy for SMEs (competitor blogs, so biased).
- **General**: mid-year statutory changes need manual rework. Examples: the EPF ceiling moved mid-month on 17 Sep 2026, WB PT changed from 1 Oct 2026, and Odisha abolished PT. Rate tables are sometimes updated late.

---

## Part B: Indian law as of December 2026

### B.1 Labour codes (all four in force from 21 Nov 2025)

| Topic | Rule | Source | Conf. |
|---|---|---|---|
| Commencement | All four codes effective 21 Nov 2025. Central rules notified 8 May 2026: Wages (Central) Rules 2026, G.S.R. 343(E), short title corrected by G.S.R. 629(E) on 15 Jul 2026; Social Security (Central) Rules 2026, G.S.R. 344(E). State rules vary. | [PIB 2192463](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2192463&amp=&lang=1&amp=&reg=3), [PRS wages rules](https://prsindia.org/billtrack/code-on-wages-central-rules-2026), [PRS SS rules](https://prsindia.org/billtrack/the-social-security-central-rules-2026), [BDO](https://www.bdo.in/en-gb/insights/alerts-updates/alert-final-central-rules-notified-under-all-four-labour-codes) | High |
| "Wages" and the 50% rule | Code on Wages s.2(y). Basic + DA + retaining allowance are wages. The listed exclusions include HRA, conveyance, overtime, commission, bonus, and employer PF/NPS. If the excluded payments other than gratuity and retrenchment pay exceed **50% of total remuneration** (or a notified %), **the excess is added back to wages**. The same definition applies across all four codes. | [PIB backgrounder](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251121701501.pdf), [labour.gov.in FAQ](https://labour.gov.in/sites/default/files/faqs_on_labour_codes.pdf), [Code text](https://www.indiacode.nic.in/bitstream/123456789/15793/1/aA2019-29.pdf) | High |
| Effect on PF / gratuity / bonus / leave | The higher wage base raises **gratuity**, which is computed on code wages (some advisers say this applies to exits after 21 Nov 2025 for the whole service period). It raises **leave encashment** and the **bonus** base. For **PF**, the SS Code wage definition applies to contributions. Up to the ₹25,000 ceiling most structures will now pay more PF, so CTC restructuring is expected. The final SS rules dropped the draft's gratuity-wage exclusions. | [ICAI via BT](https://www.businesstoday.in/personal-finance/news/story/what-the-new-labour-codes-mean-for-your-salary-gratuity-icai-breaks-it-down-508922-2025-12-31), [KPMG](https://kpmg.com/in/en/blogs/2025/12/implementation-of-labour-codes-what-changes-and-road-ahead.html), [BT gratuity](https://www.businesstoday.in/personal-finance/news/story/labour-codes-2025-how-gratuity-payment-will-change-under-new-laws-a-quick-calculator-look-through-510956-2026-01-14) | High (rule) / Medium (retrospective effect) |
| Gratuity: fixed-term employees | SS Code s.53: FTEs become eligible after **1 year** of continuous service, pro rata. Others still need 5 years, except on death or disablement. Formula: 15 days' wages per year, 26-day month. | [PIB SS Code](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2192795&reg=48&lang=2) | High |
| Wage payment time limits | Code on Wages s.17(1). Daily wages: end of shift. Weekly: last working day of the week. Fortnightly: within 2 days of the fortnight's end. **Monthly: before the 7th day of the next month.** The old Payment of Wages Act "10th day for 1,000+ workers" rule is gone with the repealed Act. | [Code text](https://www.indiacode.nic.in/bitstream/123456789/15793/1/aA2019-29.pdf) | High (statute text known; site blocked fetch) |
| F&F on exit | s.17(2): on removal, dismissal, retrenchment **or resignation**, wages are due **within 2 working days**. This covers wages; gratuity has its own 30-day rule under the SS Code. Gap: many firms still run 30–45 day F&F. | Same | High (statute) / Medium (whether it covers every F&F component; legal opinion varies) |
| Deductions cap | s.18: total deductions are capped at 50% of wages. Loan EMIs and recoveries must fit within it. | Same | High |
| Bonus | Chapter IV in force 21 Nov 2025 (Payment of Bonus Act repealed). Notifications dated 25 Aug 2026, effective retrospectively from 21 Nov 2025: **eligible if wages ≤ ₹21,000/month** and 30 working days in the year. **Computed on ₹7,000 or the minimum wage, whichever is higher.** Minimum **8.33%** (or ₹100), maximum **20%** of wages, from allocable surplus. One advisory argues ₹21,000 caps the calculation rather than eligibility. | [SCC Online](https://www.scconline.com/blog/post/2026/08/26/bonus-rules-under-code-on-wages-eligibility-calculation/), [Taxmann](https://www.taxmann.com/post/blog/bonus-under-code-on-wages-2019-allocable-surplus-set-on-set-off/), [PRS](https://prsindia.org/billtrack/code-on-wages-central-rules-2026) | High (8.33/20) / Medium (₹21k and ₹7k notifications) |
| Minimum wage / floor wage | s.9 national floor wage: **not yet notified** as of the latest sources (mid/late 2026). The Wages Rules 2026 set the method (revised every 5 years; monthly = daily × 26; hourly = daily ÷ 8) but no amount and no formula inputs. State minimum wages stay operative, and VDA is revised every April and October. | [PRS](https://prsindia.org/billtrack/code-on-wages-central-rules-2026), [Outlook Business](https://www.outlookbusiness.com/economy-and-policy/centre-clears-labour-code-rules-missing-min-wage-formula-raises-red-flags), [Taxmann](https://www.taxmann.com/post/blog/floor-wage-section-9-code-on-wages-vs-minimum-wage/) | Medium |
| Gig/platform workers | SS Code s.114(4): aggregators pay **1–2% of annual turnover, capped at 5% of payouts** to gig workers. Commencement and rate **not notified** as of Sep 2026. Workers must be registered on the portal within 45 days. Relevant only if a customer is an aggregator. | [Chambers](https://chambers.com/articles/epf-compliance-in-the-gig-economy-is-indias-new-social-security-framework-enough), [PIB factsheet](https://pib.gov.in/FactsheetDetails.aspx?Id=150554) | Medium |
| Crèche | 50 or more employees: crèche, or a crèche allowance of at least ₹500 per child per month under an agreement (SS rules). A possible payroll component. | [PRS SS rules](https://prsindia.org/billtrack/the-social-security-central-rules-2026) | Medium |

### B.2 Income tax: FY / "tax year" 2026-27

| Topic | Rule | Source | Conf. |
|---|---|---|---|
| New Act in force | **Income-tax Act 2025 replaced the 1961 Act from 1 Apr 2026.** "Tax year" replaces previous year / assessment year. **Income-tax Rules 2026**: Notification 22/2026, G.S.R. 198(E), dated 20 Mar 2026. | [incometaxindia rules page](https://www.incometaxindia.gov.in/en/income-tax-rule-2026), [G.S.R. 198(E)](https://www.incometaxindia.gov.in/w/notification-no.-22/2026-f.-no.-370142/41/2025-tpl-/-g.s.r.-198-e-), [salient features](https://www.incometaxindia.gov.in/documents/d/guest/english-salient-features-of-new-income-tax-act-pdf) | High |
| Renumbering (payroll) | Salary TDS: s.192 becomes **s.392**. **Form 16 becomes Form 130** (16A becomes 131). **Form 24Q becomes Form 138**. 26AS becomes 168. Perquisite valuation: Rule 3 becomes **Rule 15**. Rebate: 87A becomes s.156. New regime: 115BAC becomes s.202. Exemptions moved into Schedules (leave encashment and gratuity: Schedule II, though some cite s.19). **FY 2025-26 still uses Form 16 / 24Q**; the new forms start with Q1 of TY 2026-27. Form 12BB has a new number too; check the Rules. | [BT](https://www.businesstoday.in/personal-finance/news/story/form-16-to-form-130-new-income-tax-act-brings-in-new-forms-from-april-1-522253-2026-03-25), [Zoho academy](https://www.zoho.com/in/payroll/academy/taxes-and-compliance/new-income-tax-act-2025.html), [ClearTax](https://cleartax.in/s/tds-and-tcs-changes-from-april-2026) | High (392/130/138) / Medium (156, 202, Schedule II) |
| New regime (default) slabs | 0–4L nil; 4–8L 5%; 8–12L 10%; 12–16L 15%; 16–20L 20%; 20–24L 25%; >24L 30%. Unchanged by Budget 2026. | [BT](https://www.businesstoday.in/personal-finance/tax/story/tax-slabs-fy-2026-27-what-budget-2026-changed-for-individual-taxpayers-and-which-regime-works-best-514044-2026-02-01), [Finance Bill 2026](https://incometaxindia.gov.in/Budgets%20and%20Bills/2026/Finance_Bill-2026.pdf) | High |
| Rebate | New regime: up to ₹60,000 where total income ≤ ₹12 lakh, with marginal relief just above. Not available against special-rate income. Old regime: ₹12,500 up to ₹5 lakh. | Same | High |
| Standard deduction | ₹75,000 new regime; ₹50,000 old regime. | Same | High |
| Old regime | 0–2.5L nil; 2.5–5L 5%; 5–10L 20%; >10L 30% (seniors 3L/5L). The employee must opt in; the employer uses the new regime by default. | [taxguru rates](https://taxguru.in/income-tax/income-tax-rates-ay-2026-27-ay-2027-28.html) | High |
| Surcharge | 10% over ₹50L; 15% over ₹1Cr; 25% over ₹2Cr. **New regime capped at 25%.** Old regime 37% over ₹5Cr. Marginal relief applies. | [Taxmann](https://taxmann.com/post/blog/tax-rates-surcharge-cess), [ClearTax](https://cleartax.in/s/marginal-relief-surcharge) | Medium (Finance Act 2026 text not opened) |
| Cess | 4% health & education cess on tax + surcharge. | [incometaxindia rates](https://incometaxindia.gov.in/Documents/Left%20Menu/TAX%20RATES_Indvl.htm) | High |
| Perquisites (Rule 15, revised values) | Meals: exempt up to **₹200 per meal** (was ₹50). Interest-free/concessional loan threshold: **₹2 lakh** (was ₹20,000), SBI rate benchmark. Gifts/vouchers: nil up to **₹15,000** a year (was ₹5,000). Car perquisite values sharply higher; an EV rule added. Exact car figures to be checked in the Rules. | [EY](https://www.ey.com/en_in/technical/alerts-hub/2026/03/key-changes-under-the-income-tax-rules-2026), [Khaitan](https://www.khaitanco.com/sites/default/files/2026-02/ERGO%20-%20Salary%20Taxation%20Revamped%20-%2027%20February%202026.pdf), [KPMG](https://kpmg.com/xx/en/our-insights/gms-flash-alert/2026/flash-alert-2026-051.html) | Medium (meal/loan/gift) / Low (car amounts) |
| Leave encashment exemption | Non-government employees: **₹25 lakh lifetime** on retirement or resignation. Carried into the 2025 Act. | [BT](https://www.businesstoday.in/personal-finance/tax/story/bt-explainer-heres-how-rs-25-lakh-leave-encashment-can-be-tax-free-for-you-523958-2026-04-03), [incometaxindia Sch II](https://www.incometaxindia.gov.in/w/schedule-ii-9) | High (amount) / Medium (provision number) |
| Gratuity exemption | **₹20 lakh** lifetime; not raised by Finance Act 2026. | [taxclue](https://taxclue.in/blog/exempt-incomes-income-tax-act-2025-schedules-ii-vii) | Medium |
| TDS deposit | By the **7th** of the next month; **March by 30 April**. Unchanged. | [ClearTax](https://cleartax.in/s/tds-and-tcs-changes-from-april-2026) | High |
| Form 138 (24Q) due dates | Q1 31 Jul; Q2 31 Oct; Q3 31 Jan; Q4 31 May. | [SGCMS](https://www.sgcms.com/regulatory-updates/income-tax-rules-2026/) | Medium |
| Form 130 (Form 16) | Issue by **15 June** after the tax year. | Same; [Zoho](https://www.zoho.com/in/payroll/academy/taxes-and-compliance/new-income-tax-act-2025.html) | Medium |

### B.3 EPF and ESI

| Topic | Rule | Source | Conf. |
|---|---|---|---|
| **EPF wage ceiling** | **₹25,000/month from 17 Sep 2026** (was ₹15,000), notified under the SS Code by S.O. 5109(E). September 2026 is a split month: up to 16 Sep on ₹15,000, from 17 Sep on ₹25,000, with the extra contribution remitted in the September ECR. | [AIR news](https://newsonair.gov.in/govt-raises-epf-wage-ceiling-from-rs-15000-to-rs-25000-per-month/), [Nishith Desai](https://www.nishithdesai.com/research-and-articles/hotline/hr-law-hotline/raising-the-epfo-bar-central-government-increases-the-wage-ceiling-to-inr-25000-15634), [Khaitan](https://www.khaitanco.com/sites/default/files/2026-09/Ergo_Revision%20of%20Ceiling%20on%20EPF%20Contributions_22%20September%202026.pdf), [SCC](https://www.scconline.com/blog/post/2026/09/19/labour-ministry-notifies-25000-wage-ceiling-under-social-security-code/) | High |
| Rates | Employee 12%. Employer 12%, split EPS **8.33%** (on wages up to the ceiling, so at most ₹2,083) and EPF 3.67% plus the remainder. 10% for notified small or sick establishments. Contribution above the ceiling is voluntary, with a joint option. | [Razorpay](https://razorpay.com/payroll/epfo-wage-ceiling-is-now-%E2%82%B925000-what-employers-need-to-know), [BT](https://www.businesstoday.in/personal-finance/story/from-rs1800-to-rs3000-how-epf-contributions-change-under-the-new-rs25000-wage-ceiling-559855-2026-10-06) | High |
| EDLI / admin | EDLI 0.5% (on wages up to the ceiling). Admin charge 0.5% of PF wages, minimum ₹500 (₹75 for non-functional establishments). No 2026 change found. | [Razorpay](https://razorpay.com/payroll/epfo-wage-ceiling-is-now-%E2%82%B925000-what-employers-need-to-know) | Medium |
| EPS eligibility | New joiners above the ceiling, and members aged 58 or over, get no EPS. How the 2014 "above-ceiling" cohort is treated after the ceiling rise needs an EPFO circular. | — | Low (open question) |
| ECR | Monthly ECR plus payment by the **15th** of the next month on the EPFO unified portal; UAN must be linked to Aadhaar. | epfindia (not fetched) | High (long-standing) |
| International workers | PF on **full salary, no ceiling**, unless the worker is covered by a Social Security Agreement country with a certificate of coverage. No 2026 change found. | — | Medium |
| **ESI ceiling** | **₹21,000/month (₹25,000 for persons with disability)**, re-notified under SS Code Chapter IV by **S.O. 6339(E), effective 21 Nov 2026**. Exempted-employee test by S.O. 6338(E). Same amount as before, new legal basis. | [SGCMS](https://www.sgcms.com/regulatory-updates/esic-wage-ceiling-and-exempted-employee-re-notified-under-the-social-security-code/), [Maheshwari](https://www.maheshwariandco.com/press-release/esic-wage-ceiling-2026-%e2%82%b921000-limit-notified/) | High |
| ESI rates and periods | Employee **0.75%**, employer **3.25%** of gross wages. Contribution periods **Apr–Sep and Oct–Mar**: an employee who crosses ₹21,000 mid-period stays covered until the period ends. Due by the 15th of the next month. | esic.gov.in (not fetched) | High (long-standing) |

### B.4 Professional Tax (salaried, monthly unless stated)

| State | Slabs | Source | Conf. |
|---|---|---|---|
| Karnataka | < ₹25,000 nil; ≥ ₹25,000: ₹200/month, **₹300 in February** (₹2,500/yr). Act 33 of 2025, from 1 Apr 2025. | [taxguru](https://taxguru.in/?p=959189), [K&S](https://ksandk.com/newsletter/karnataka-professional-tax-higher-income/) | High |
| Maharashtra | **Men**: ≤7,500 nil; 7,501–10,000 ₹175; >10,000 ₹200 (₹300 Feb). **Women**: ≤25,000 nil; above that ₹200 (₹300 Feb). | [mahagst schedule](https://www.mahagst.gov.in/public/uploads/menufiles/PT%20Rate%20Schedule%20updated%20upto%2031.03.2025%20(1)%20(1).pdf), [Khaitan](https://www.khaitanco.com/sites/default/files/2023-04/Ergo_18042023_0.pdf) | High |
| Tamil Nadu (Chennai) | **Half-yearly income**: ≤21,000 nil; 21,001–30,000 ₹180; 30,001–45,000 ₹425; 45,001–60,000 ₹930; 60,001–75,000 ₹1,025; >75,000 ₹1,250. Paid by 30 Sep / 31 Mar. **Rates vary by local body.** | [Ascent](https://ascent-hr.com/notification/professional-tax-slab-revision-chennai/) | Medium |
| Telangana | ≤15,000 nil; 15,001–20,000 ₹150; >20,000 ₹200. | [Zoho PT](https://www.zoho.com/in/payroll/academy/taxes-and-compliance/professional-tax-rules.html) | Medium |
| West Bengal | **From 1 Oct 2026**: ≤20,000 nil; 20,001–30,000 ₹100; 30,001–50,000 ₹140; 50,001–1,00,000 ₹170; >1,00,000 ₹208. Apr–Sep 2026 on the old slab (≤10,000 nil; ₹110/130/150/200). WB Finance Act 2026; notice of 16 Sep 2026. | [TeamLease](https://teamleaseregtech.com/updates/article/60103/west-bengal-finance-department-amendment-of-professional-tax-schedule/), [taxaj](https://www.taxaj.com/learn/west-bengal-professional-tax-new-slabs-2026/) | Medium |
| Gujarat | ≤ ₹11,999 nil; ≥ ₹12,000 ₹200 (₹2,500 cap). From Apr 2022. | [Gujarat CT schedule](https://commercialtax.gujarat.gov.in/vatwebsite/download/schedule/Rate_of_Profession_Tax.pdf) | High |
| Andhra Pradesh | ≤15,000 nil; 15,001–20,000 ₹150; >20,000 ₹200. | [factohr](https://factohr.com/?p=25424) | Medium |
| Kerala | **Half-yearly**: starts at ₹12,000 per half-year and reaches ₹1,250 at ≥ ₹1,25,000. Middle bands differ between sources (₹120 vs ₹320 for the lowest band). Collected by local bodies. | [Zoho PT](https://www.zoho.com/in/payroll/academy/taxes-and-compliance/professional-tax-rules.html) | Low (verify with the panchayat or municipality schedule) |
| Madhya Pradesh | **Annual income**: ≤2.25L nil; 2.25–3L ₹1,500/yr (₹125/m); 3–4L ₹2,000/yr (₹167/m); >4L ₹2,500/yr (₹208/m, ₹212 last month). | [bankbazaar MP](https://11estates.bankbazaar.com/tax/madhya-pradesh-professional-tax-slab-rate.html) | Medium |
| Odisha | **Abolished from 1 Apr 2026** (Repeal Ordinance 2026, gazette 21 Apr 2026). Deposit tax deducted up to Mar 2026; dues before then are disputed. | [SCC](https://www.scconline.com/blog/post/2026/04/23/odisha-repeals-levy-of-professional-tax-effective-from-1-april-2026/), [Deccan Chronicle](https://www.deccanchronicle.com/nation/in-other-news/odisha-scraps-professional-tax-directs-halt-to-salary-deductions-from-april-2026-1952256) | High |
| **No PT** | Delhi, Haryana, Rajasthan, Uttar Pradesh, Uttarakhand, Himachal Pradesh, J&K, Ladakh, Chandigarh, Arunachal Pradesh, Odisha (from Apr 2026), and most UTs. Punjab has no PT but levies a **Punjab State Development Tax (₹200/month)**, which payroll must deduct the same way. | Compiled from [Zoho PT](https://www.zoho.com/in/payroll/academy/taxes-and-compliance/professional-tax-rules.html) and others | Medium |

The constitutional cap is ₹2,500 per person per year (Art. 276). The model must support monthly, half-yearly and annual-income bases, gender-specific slabs, a February top-up, local-body variants, and effective-dated changes in the middle of a year (WB, Odisha).

### B.5 Labour Welfare Fund (employee / employer)

| State | Amount | Periodicity / due | Conf. |
|---|---|---|---|
| Maharashtra | ₹25 / ₹75 (from 2024) | Half-yearly (Jun, Dec); due 15 Jul / 15 Jan | Medium |
| Karnataka | ₹50 / ₹100 (revised; some sources still say ₹20/₹40) | Annual (Dec); due 15–31 Jan | Low |
| Tamil Nadu | ₹20 / ₹40 (some sources say ₹10/₹20) | Annual (Dec); due 31 Jan | Low |
| Telangana | ₹2 / ₹5 | Annual; due 31 Jan | Medium |
| Andhra Pradesh | ₹30 / ₹70 | Annual; due 31 Jan | Low |
| Gujarat | ₹6 / ₹12 | Half-yearly (Jun, Dec) | Medium |
| West Bengal | ₹3 / ₹15 | Half-yearly | Medium |
| Madhya Pradesh | ₹10 / ₹30 | Half-yearly | Medium |
| Haryana | 0.2% of salary up to ₹34 / employer twice the employee share | Monthly | Medium |
| Punjab | ₹5 / ₹20 | Monthly | Medium |
| Delhi | ₹0.75 / ₹2.25 | Half-yearly | Medium |
| Kerala, Goa, Odisha, Chandigarh | Kerala and Goa revised recently; check | — | Low |

Sources: [salarybox](https://salarybox.in/blog/labour-welfare-fund-lwf-state-wise-rates-due-dates-employer-obligations/), [L&S](https://employmentlaw.lkslaw.com/lwf), [greytHR wiki](https://www.greythr.com/wiki/acts/labour-welfare-fund-india), [Deloitte MH](https://www2.deloitte.com/content/dam/Deloitte/in/Documents/tax/in-tax-enhancement-in-labour-welfare-fund-noexp.pdf). **No official board page was opened. Every LWF row needs checking against the state board before it ships.**

---

## Must-have for India (legal)

- [ ] Code wages engine: s.2(y) 50% add-back computed every run, with the notified % as a setting. Used for PF (under the ceiling), gratuity, leave encashment and bonus.
- [ ] EPF: ₹25,000 ceiling, **effective-dated** (proration for the 17 Sep 2026 split month); 12% / 8.33% / 3.67%; EDLI 0.5%; admin 0.5% (minimum ₹500); voluntary higher wages; age-58 EPS stop; international workers (no ceiling, SSA certificate of coverage); ECR file by the 15th.
- [ ] ESI: ₹21,000 (₹25,000 for disabled employees), 0.75% / 3.25%, coverage continues to the end of the contribution period, challan/return by the 15th.
- [ ] PT engine with effective-dated state rules: monthly, half-yearly and annual bases, gender slabs, February top-up, local-body variants, Odisha repeal, WB from 1 Oct 2026, Punjab development tax.
- [ ] LWF by state and periodicity, including Haryana's percentage formula.
- [ ] Income tax under the 2025 Act: new regime by default, old regime by opt-in; slabs, s.156 rebate with marginal relief, standard deduction, surcharge (25% cap in the new regime) with marginal relief, 4% cess; Rule 15 perquisites; ₹25L leave-encashment and ₹20L gratuity exemptions with lifetime tracking; monthly projection with recalculation.
- [ ] TDS deposit by the 7th (30 Apr for March); **Form 138** quarterly (FVU/NSDL text file); **Form 130** by 15 June; old Form 16 / 24Q for FY 2025-26 periods and corrections. Form labels must switch by tax year.
- [ ] Declarations and proofs (the Form 12BB successor), and previous-employer income for mid-year joiners.
- [ ] Wage payment by the 7th of the month (an alert if a run is late); **F&F wages within 2 working days**; gratuity within 30 days; deductions ≤ 50% of wages.
- [ ] Gratuity: 5 years, or 1 year pro rata for FTEs; 15/26 formula on code wages; death and disablement waiver.
- [ ] Bonus: eligible at ≤ ₹21,000; computed on the higher of ₹7,000 or minimum wage; 8.33%–20%; set-on/set-off; paid within 8 months of year end.
- [ ] Minimum-wage check against state rates, including VDA (revised April and October), with a floor-wage setting ready for when it is notified.
- [ ] Statutory registers and payslip in the Wages (Central) Rules 2026 formats; audit trail; data kept for the statutory period.

## Expected by buyers

- [ ] Guided pay run with pre-run validation and anomaly flags (the Keka bar).
- [ ] Arrears (revisions, LOP reversals, holds), off-cycle runs, salary hold/release.
- [ ] F&F in the run: notice recovery or payout, encashment, gratuity, loan closure, asset recovery, settlement letter.
- [ ] Loans and advances with EMI schedules, prepayment, perquisite interest under Rule 15.
- [ ] Reimbursements and FBP (fuel, telephone, meals at ₹200/meal, LTA) with bills.
- [ ] Bank payouts: at minimum, bank-format files for the main banks; ideally a direct API (ICICI/HDFC/Axis/YES) with failed-payout retry rather than rebuilding the batch.
- [ ] Statutory **payment**, not only file generation (RazorpayX sets this bar).
- [ ] Accounting journals: Tally XML and Zoho Books, with cost-centre mapping.
- [ ] ESS: payslips, tax worksheet, regime comparison, declarations and proofs, Form 130 download, loan requests, mobile app.
- [ ] Reports: pay register, variance against last month, CTC, statutory summaries; export to Excel.
- [ ] Multi-entity, multi-state, and payroll roles with maker/checker approval.
- [ ] Fast support in payroll week, which buyers say competitors lack.

## Standout ideas for YukthiX

1. **"Law change radar" with effective dates.** Every statutory rate is stored as a dated row with its gazette link and confidence. When a change lands in the middle of a period (EPF on 17 Sep, WB PT on 1 Oct, Odisha repeal), the run splits or prorates automatically and the payslip explains why. Competitors patch these changes by hand and late.
2. **Labour-code wage-restructure simulator.** For each employee, show the 50% add-back, the extra PF, gratuity and bonus cost, and the take-home change. Suggest compliant CTC rebalancing, with the company keeping control as a policy setting.
3. **"Paid on time" guard.** A countdown to the s.17 deadlines (the 7th of the month, 2 working days for F&F), a block or escalation when an exit's F&F will miss the 2-day limit, and a register showing compliance. Few products treat the 2-day rule as a hard rule yet.
4. **Old-Act / new-Act form bridge.** One screen that issues Form 16 / 24Q for FY 2025-26 corrections and Form 130 / 138 for TY 2026-27, chosen by period. This removes a confusion that will last into 2027.
5. **Ask YukthiX for payroll.** "Why did my take-home drop in October?" gets an answer with the line items (EPF ceiling), the law link and the confidence level. A pre-run AI diff explains each outlier against last month.
6. **Statutory pay-and-file with proof.** Generate ECR, ESI, PT and TDS challans, pay them through a banking partner, and attach the receipts to the run. This matches RazorpayX without making a bank account mandatory.
7. **Live-rate PT/LWF directory (also a marketing asset).** A public, sourced, dated state table. It doubles as SEO, given how inconsistent the blogs are, as this research shows.
8. **Gratuity and leave-encashment liability tracker.** A running accrual on code wages, with FTE 1-year pro rata and a lifetime-exemption ledger (₹20L / ₹25L) carried across employers through the previous-employer declaration.

---

**Open items to verify before build:** the text of the Finance Act 2026 surcharge schedule; car perquisite amounts in Rule 15; the EPS treatment of above-ceiling members after the ceiling rise; the Kerala PT and all LWF rows against state notices; whether the s.17(2) 2-day limit covers every F&F component; the new number for Form 12BB.
