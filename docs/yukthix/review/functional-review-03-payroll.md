# Functional review 03: Payroll & statutory (14 Dec 2026)

Sources:
- Code inventory, read-only, 14 Dec. Code is in apps/api/src/payroll, the statutory rule packs and statutory/evaluator.ts.
- Research: docs/yukthix/reference/competitor-notes/payroll-research-2026-12.md. Several official sites blocked automated reading, so check figures marked Low before relying on them.

## Verdict
Payroll is the most complete area. It is already up to date with the 2025-26 law changes:
- **Labour codes:** the 50% wage rule, with allowances above half added back; gratuity under the Social Security Code, including 1 year for fixed-term staff; final settlement due in 2 working days; Code on Wages bonus with set-on and set-off.
- **PF:** the ceiling rose to 25,000 from 17 Sep 2026.
- **Income-tax Act 2025:** Form 130 replaces Form 16, Form 138 replaces 24Q, and salary TDS is s.392. Both regimes have marginal relief.
- **Professional tax:** West Bengal's new schedule and Odisha's abolition are in.

It is on par with Keka and greytHR on the pay run, arrears, loans, final settlement, the second-person check, registers and Tally/Zoho/SAP journals.

## A. Must fix (law)
| # | Gap | Fix |
|---|---|---|
| A1 | **Minimum wage tables** only for Karnataka and Tamil Nadu. A pay below the state minimum is illegal | Official tables for every state, the same way as the leave table: updatable, dated, with zones and skill levels plus DA. Fix check M4: compare "wages" under the Code (not gross) and pro-rate for LOP months instead of skipping them |
| A2 | **Professional tax not seeded:** Kerala, Bihar, Jharkhand, Manipur, Nagaland, Tripura, Meghalaya, Puducherry, Punjab, Chhattisgarh, Goa | Official slabs per state; mark the states that have no PT |
| A3 | **Labour welfare fund missing:** Haryana, Goa, MP, Chhattisgarh, Kerala. Existing rows are research-confidence Low | Official rates and frequency for every state |
| A4 | **9 items waiting for the CA:** R2 PF ceiling mid-month, R4 Maharashtra PT for other genders, R5 PF for international workers, R6 higher pension, R8 employer NPS cap, M1 EPS eligibility, M8 rounding tax to Rs 10, the September 2026 PF split, 87A section mapping | One combined CA list covering leave, attendance and payroll |
| A5 | IN.PENALTY still cites the 1961 Income-tax sections | Renumber to the 2025 Act |

## B. Should add
| # | Item | Why |
|---|---|---|
| B1 | ~~VPF~~ already built (feature matrix 14 Dec); switch on the built payslip PDF password | Correction from the matrix check |
| B2 | **Direct salary payout and challan payment through a bank or partner API** | RazorpayX's selling point. Today we only make bank and challan files |
| B3 | Mid-year PF/tax true-up | Was cut; buyers expect the TDS true-up before March |
| B4 | Host-state PT for people on assignment (EMP-07) and the penny-drop cooling exception (SEC-25) | Rule gaps |

## C. Ideas, later
- A "Why is my net pay this?" explanation line on the payslip.
- A month-end readiness score shown to HR before the run, since buyer complaints are about month-end support.
- Ask YukthiX answering payslip questions.

## D. Known open items
- Final settlement lines LC-06, LC-07 and LC-21 are being built in W-021.
- Almost every rule pack carries a `verify:true` flag (CA checklist §6).
- PLT-54 payout readiness and the filing partner are pending.
- PAY-43 Group health is parked.
