# Products and billing: design note (2462 to 2465, AS-7)

Design-note writer, 7 Dec 2026. **Updated the same day with the founder's answers 3113 to 3136** (compare-summary.md,
the 7 Dec billing answers section). A design note only: nothing here is built. The "one product only" design (answer
3132: Hire-only and Assess-only companies, sign-ins without employee records, the hired handover, adding HR later) is
in `one-product-design.md`; this note does not repeat it.

Sources: spec P14 (`docs/yukthix/design/P14-billing-tenant-lifecycle.md`, YX-BILL / YX-TEN / YX-CONSOLE), D18 (one
published price), and two founder briefs that are **queued but not built**: `docs/yukthix/briefs/usage-control-brief.md`
(prepaid quantities, blocks, buy on the spot, unpaid states) and `docs/yukthix/briefs/company-onboarding-brief.md`
(products at sign-up, trial end job, read-only guard, switch on). Where an answer changed a brief, this note wins.

Anything legal or tax below is marked **CA to confirm** or **lawyer to confirm**. No rate, code or limit is written into
code: they go in rule sets (P07 data) or platform settings, so the CA's answer is a data change.

Wording (answer 3115, brand guidelines line 125): never "plan", "tiers", "premium" or "upgrade" in product text. Code
names such as the `plans` table are named in backticks only.

## What exists, and what is missing

| Exists (checked in the code) | Where | How billing uses it |
| --- | --- | --- |
| Catalogue: `products` (code, name, unit, `features[]`), dated `product_prices` (INR / USD, unit price, monthly minimum; never edited, a trigger refuses deleting one in force), `organization_products` (company × product, forced RLS) | `apps/api/prisma/schema.prisma` (models `Product`, `ProductPrice`, `OrganizationProduct`); migrations `20261012000000_platform_console`, `20261204120000_hrms_price_96` | The catalogue. Rows today: `hrms` ₹96 / $1, minimum ₹499 / $5; `service_desk` ₹999 / $10. **No `hire`, no `assess`** (the usage-control brief adds them). |
| Price rules: a rise starts at least 90 days out, a cut may start at once; step-up; audited | `apps/api/src/platform/platform.service.ts` (`isRise`, `schedulePrice`, `withdrawPrice`, `PRICE_NOTICE_DAYS = 90`); `platform.controller.ts` (`platform.plans.manage`, `@RequireStepUp()`) | Reused as is. A smaller multi-product discount is a rise. |
| Staff console catalogue screen | `packages/yx-ui/src/screens/console/plans.tsx` (`PlansScreen`), web `apps/web/app/staff/(console)/plans` | Gains the product-to-module map and the discount (design first). |
| Company lifecycle trial / active / suspended / closed, 30-day trial, one extension | `platform.service.ts` (`MOVES`, `createCompany`, `extendTrial`); `organizations.lifecycle`, `trial_ends_at` | Company-level. Per-product trial is new (section 5). |
| Module switch and API gate: a switched-off module's routes answer 403 `MODULE_OFF`, data kept | `apps/api/src/org-structure/modules.ts` (`MODULES`, `ModuleGateInterceptor`); web `apps/web/lib/yx-modules.ts` | **The entitlement gate.** It has gaps: People, Payroll and Compliance have no API paths, Assess is not a module, Hiring misses `/jobs`, `/pipeline/entries`, `/interviews`, `/offers` (one-product-design.md, section 1). |
| Settings › Billing & Account 8.1, 8.2, 8.3, read only | `apps/api/src/account/account.service.ts` (`billing`), `GET /account/billing`; `packages/yx-ui/src/screens/settings/account-live.tsx`; menu label "Plan & add-ons" at `apps/web/lib/yx-nav.ts:692` | Replaced by the one live billing page (PLT-19, answer 3125). The menu label changes (3115). |
| Old exam-app plans and Stripe: `plans`, `organizations.plan_id`, `billing_status`, Stripe webhook; soft-limit emails | `apps/api/src/billing/` (`plans.service.ts`, `stripe-webhook.controller.ts`, `quota.service.ts`, `usage.service.ts`); "Consider upgrading your plan" at `quota.service.ts:71`; `checkSoftLimit` called at `apps/api/src/users/users.service.ts:167` | **Removed** (answer 3122): plan code, the upgrade email, the old candidate limit, staff plan routes. The `plans` table stays only for the AI usage limit. |
| One GST invoice engine (staffing desk): paise as bigint, `gstSplit`, `creditProblem`, `splitTds`, `eInvoiceState`, `nextReminder`, `financialYear`; a series per GSTIN per financial year (≤ 16 characters); credit notes; receipts with TDS; PDF from rule set `GST.INVOICE_R46` | `apps/api/src/staffing/billing-rules.ts`, `billing.service.ts`, `invoice-pdf.ts` | **Reuse the pure functions and the PDF builder** (moved to `packages/shared/src/billing/`). New tables: YukthiX's invoices to a company never show in its staffing desk. |
| Usage alerts at 80 % / 100 %, de-duplicated | `quota.service.ts`, table `billing_notices` | Reused for the per-product quantity alerts. |
| Kept statutory records on company deletion | `company_statutory_tables()`, `purge_company` | YukthiX's invoices, credit notes and payments go in this list. |
| Customer kit designs | `platform-a/integrations.tsx` `BillingScreen` (PLT-19); `platform-b/growth-screens.tsx` `SwitchOnCard` (PLT-40), `TrialExtensionDialog` (PLT-42), `TrialReadOnlyScreen` (PLT-43), `CancellationFlow` (PLT-52) | Only the PLT-40 module card is live. PLT-19 and PLT-40 change in the kit first (3125, 3123); PLT-40's design heading "This needs a paid plan" (`growth-screens.tsx:291`) breaks 3115. |

**Missing** (nothing in code): `hire` and `assess` rows, the product-to-module map, per-product trial, paid quantity and
purchases (usage brief), YukthiX's invoices, credit notes, payments, mandates, an Indian gateway, webhook idempotency,
the dunning job, console invoice and dunning queues, the product picker, the payment-method screen, the `billing.*`
notifications of APX-A.

## 1. Decisions (founder answers 3113 to 3136 unless marked)

- **Three products, one public price list** (D18). Each product has one price per unit and a monthly minimum, set in the
  console as data, never in code.
  - **YukthiX HR**: ₹96 an employee, everything HR included (3113). It stays one product. Separate prices for parts of
    HR only after a website and brand change, with 6 months' notice and no customer losing a feature.
  - **YukthiX Hire**: ₹96 a recruiter seat, **for every company, HR included** (3118). A seat is needed to post jobs or
    move candidates. Hiring managers who only raise requisitions or review, and interviewers who only give feedback,
    cost nothing.
  - **YukthiX Assess**: ₹96 a test attempt started, always full price; proctoring costs nothing extra (3116, 3128).
    Bought attempts end at month end, no rollover. An invitation still open at month end keeps its place into the next
    month (site promise).
  - **Service Desk**: hidden and not charged until its price is on the website (3119).
- **Multi-product discount** (3114): automatic when a company holds 2 or more products; shown on the pricing page first.
  It replaces the 18 Nov "one price for everything". The button is "Switch to YukthiX One" (3115); the name "One"
  still needs a brand decision. Dropping back to one product ends the discount from the next month (3133).
- **Pay in advance** (3117). The invoice shows the quantities bought, never a list of people.
- **Monthly by default, no lock-in** (3120). Yearly prepay by bank transfer at the same price, no yearly discount.
- **One price for every payment method** (3129): no card surcharge, no bank-transfer discount.
- **Retired** (3130): band pricing, the yearly discount, the ₹799 Service Desk founding offer. Remove "no card fee" from
  the site calculator (3129).
- **Trials**: company trial 30 days (YX-TEN-08). A live company trying an extra product: 30 days, once per product (3123).
- **Billing starts at go-live** (YX-BILL-12). The first-month minimum is charged only for the days live (3124).
- **Buy more and lower** (usage brief, 3131): buy at once, charged for the days left. Lowering: monthly payers from the
  next month; yearly payers at renewal, no cash refund. A yearly payer buying more mid-year pays for the months left.
- **Unpaid bill** (3126, site fine print): due 7 days after the invoice date. The invoice email is the first reminder;
  then reminders on the due date, +3 and +7 days. Then 15 days' grace with full use counted from the due date, 15 days
  read-only (payroll still runs), then suspended. Export always allowed; employees keep payslips, Form 16 and letters.
- **TDS** (3134): customers may deduct TDS. Record the amount kept back; reminders stop for it; the invoice closes when
  the TDS certificate arrives.
- **Refusal on the server** (3136): a product the company does not hold is refused by the API with `APP_NOT_HELD`,
  not just hidden. Message: "YukthiX Hire is not switched on for your company." (3115).
- **GST tax invoices**, corrections only by credit note (YX-BILL-04); card and bank data only at the gateway (YX-BILL-05).

## 2. Data model

### Platform tables (no `organization_id`; the catalogue exemption of `products`, P07 YX-STAT-10)

- `products` (exists) gains: `modules text[]` (ids from `MODULES` that the product unlocks; one module may belong to
  two products, e.g. the shared candidate list belongs to Hire and Assess), `standalone boolean` (can be the company's
  only product), `public boolean` (on the site and in the product picker; Service Desk false, 3119), `position int`.
  No bundles and no dependencies between products at launch (3113): HR, Hire and Assess each stand alone.
- `bundle_discounts`: `valid_from` date, `min_products int` (2 at launch), `discount_bp int`, reason, created by / at;
  unique `(min_products, valid_from)`. No UPDATE, no DELETE once in force; a lower discount is a rise (90 days).
- `billing_invoice_series`: YukthiX's GSTIN, financial year, prefix, `next_number`, `next_credit_number`, version.
- `billing_webhook_events`: provider, `event_id` (unique with provider), type, received / processed at, result, error.
  No card or bank data.
- Rule sets (dated, set by the CA or lawyer): `GST.SAAS_SUPPLY` (rate and SAC; **CA to confirm** 998314, 998315 or
  997331), `GST.STATE_CODES`, `GST.EINVOICE_WINDOW` (exist), `GST.CREDIT_NOTE_LIMIT` (30 Nov of the next year, **CA to
  confirm**), `RBI.RECURRING` (₹15,000 a debit without extra approval, 24 hours' pre-debit notice; **lawyer and Razorpay
  to confirm**).
- Platform settings (`platform-settings.ts`, with defaults): trial days 30, extension days 14, extra-product trial days
  30, invoice due days 7, reminder days after due `[0, 3, 7]`, grace days 15, read-only days 15, data kept after
  suspension 90 (P14 Q5), large-credit-note threshold ₹10,000, YukthiX's GSTIN and address.

### Company tables (all: `organization_id`, forced RLS, an `(organization_id, id)` key, **on the `rls-isolation` list**)

| Table | Columns that matter | Notes |
| --- | --- | --- |
| `organization_products` (exists) | + `status` (`trial` / `live` / `ending` / `ended`), `trial_ends_at`, `trial_used boolean`, `live_from`, `paid_quantity`, `next_quantity`, `ends_on`, `billing_cycle` (`month` / `year`), `paid_until`, `version` | Part 0a builds the quantity columns with these names. `ended` keeps the row: data stays read-only (one-product-design.md, section 5). |
| `product_quantity_changes` | product, kind (`switch_on` / `purchase` / `lower` / `staff_set` / `bundle_switch`), from, to, effective from, unit price (paise) and price row id, days or months charged, amount, by, reason, `invoice_id` | Append-only. The usage brief's purchase record. |
| `billing_profiles` | legal name, GSTIN (null = unregistered), address, state code, PO number, billing contacts, currency, expected TDS section, `is_default` | One per company at first. |
| `billing_invoices` | profile, series, kind (`invoice` / `credit_note`), `credit_of`, number (≤ 16), status, period, invoice date, due on, supplier GSTIN and state, place of supply, supply type, currency, exchange rate, taxable, CGST, SGST, IGST, total, paid, TDS kept back, `payment_state` (`due` / `part_paid` / `tds_pending` / `paid` / `written_off`), IRN, issued by / at, version | Paise as bigint. Issued = frozen by trigger. `tds_pending`: cash + TDS covers it, certificate not yet in (3134); no reminders. |
| `billing_invoice_lines` | invoice, product code, kind (`month` / `purchase` / `minimum` / `discount` / `credit`), description, SAC, quantity, rate, amount, `quantity_change_id` | Quantities only, no names (3117). |
| `billing_payments` | provider (`bank` / `razorpay` / `stripe`), provider ref, received on, amount, TDS, TDS certificate received at / by, currency, masked method label, status, recorded by | |
| `billing_allocations` | payment, invoice, cash, TDS | `splitTds` reused. |
| `billing_mandates` | provider, mandate id, kind (`enach` / `upi_autopay` / `card`), status, maximum per debit, authorised at, revoked at | Tokens and ids only. |
| `billing_dunning_events` | invoice, step (`invoice_sent` / `due` / `due_plus_3` / `due_plus_7` / `grace_ends` / `read_only` / `suspended` / `reinstated`), at, by, override, reason, expires | |

- `organizations.billing_status` (exists, Stripe values) is reused with `ok` / `grace` / `read_only` / `suspended`. It is
  not `lifecycle`: an unpaid suspension must not block employees' own payslips or the admin's export.
- Support sessions: staff read billing through the console's audited platform context, not a support session.
- Invoice PDFs are built on request from frozen rows; no stored file column.
- Company deletion: `billing_invoices`, `billing_invoice_lines`, `billing_payments`, `billing_allocations` go in
  `company_statutory_tables()` (**CA to confirm** the years).

## 3. Products, the discount and entitlements

- **Catalogue rows** (data, by migration; prices set in the console): `hrms` (YukthiX HR: every HR module), `hire`
  (YukthiX Hire: the Hiring module and the shared candidate list), `assess` (YukthiX Assess: a new Assess module and
  the shared candidate list), `service_desk` (`public = false`, 3119). The exact module lists are in
  one-product-design.md, section 1.
- **YukthiX One**: holding 2 or more products gives the `bundle_discounts` rate on each product line, automatically.
  "Switch to YukthiX One" adds the missing products in one step, prorated.
- **What a company may use** = modules of its held products (trial or live; `ended` = read-only), minus modules it
  switched off itself. One function `heldModules(tx, org)` next to `modulesOff`; `ModuleGateInterceptor` refuses a
  module of a product not held with `403 APP_NOT_HELD`. Same 15-second cache, cleared on any change. Menus, Home,
  search, notifications, reports, the public API and public routes follow the same function (one-product-design.md).
- **Trial features** (onboarding brief): live bank files, statutory filings, partner add-ons, bulk SMS / WhatsApp are
  refused per product in trial with the PLT-40 card.

## 4. Seats, quantities, proration

- **Units**: HR per active employee (and leavers to the month end of their last working day); Hire per recruiter seat =
  each active sign-in holding the recruiter key (`pipeline:manage` as the guard resolves it, `recruiterKeyHolders` in
  `apps/api/src/hiring/recruiter-key.ts:14`); Assess per attempt started, held at invitation; Service Desk per agent.
  One tested counter each (usage brief).
- **Part month** (`partMonth(unitPaise, qty, from, monthEnd)` in `packages/shared/src/billing/`): price × quantity ×
  days left (purchase day counted) ÷ days in the month, half up to the paisa. Tested on the 1st, the 15th, the last day,
  February 28 / 29 and the IST day boundary.
- **Price used**: the price in force on the 1st of the month for the whole month.
- **Monthly minimum** per product: month line = max(quantity × price, minimum). First month after go-live: the minimum
  is prorated by days live (3124). A product with 0 units and not live costs 0.
- **Invoice timing**: monthly payers, on the 1st (IST), one invoice per billing profile: this month in advance plus last
  month's mid-month purchases. Yearly payers: one invoice at the start of the paid year; buying more mid-year is billed
  at once for the months left (3131). No true-up: use cannot exceed what was paid for.

## 5. Trials, adding, removing, cancelling, dunning

- **Company trial** as YX-TEN-08 and the onboarding brief. **Extra-product trial** for a live company: 30 days, once per
  product (3123), no card, features limited as in a trial; then the product ends unless switched on.
- **Switch on** (PLT-40): sets `live_from` today and the paid quantity, writes a `switch_on` change with the part-month
  amount. Only `org:manage_billing`; others see who can.
- **Add a product or Switch to YukthiX One**: at once, part-month lines, the discount from the day the company holds 2.
- **Buy more / lower**: section 1.
- **Remove a product** (PLT-52 with its reasons): `ends_on` = end of the paid month (monthly) or paid year (yearly). It
  stays usable until then; then `ended`: data kept, read-only, export allowed (one-product-design.md, section 5). The
  last product ending is the cancellation path (YX-TEN-03). Holding one product again ends the discount next month.
- **Dunning job** (daily, IST, idempotent by invoice and step, a row before any email): invoice email (first reminder),
  due date, +3, +7 (3126); grace to due + 15 with full use; `read_only` for 15 days; then `suspended`. Paying all
  overdue invoices reinstates at once. An invoice in `tds_pending` gets no reminder. **Read-only** allows a payroll run,
  its approval and payslips; **suspended** allows only billing, export, pay now and each person's own payslips, Form 16
  and letters. Candidates see only the neutral wording. Staff overrides carry a reason and an expiry.

## 6. Invoices and credit notes with GST

- **Parties**: supplier = YukthiX's GSTIN and state; recipient = the billing profile. Place of supply for a registered
  business = its GSTIN state; for an unregistered one = its address state (**CA to confirm**). Same state → CGST + SGST,
  else IGST (`gstSplit`).
- **Numbering**: consecutive per GSTIN per financial year, ≤ 16 characters, new series each financial year, separate
  credit-note counter, under a row lock.
- **Issue**: the monthly run drafts; an anomaly (total moves more than 30 %, GSTIN missing, a negative line) goes to the
  console queue; otherwise it issues itself. Issued = frozen. PDF from `GST.INVOICE_R46` with quantities, never names.
- **Credit notes** only, against one invoice, never more than what is left, with a reason; refused after
  `GST.CREDIT_NOTE_LIMIT`. Above ₹10,000 a second staff member approves.
- **TDS by the customer** (3134): a payment records cash + TDS kept back; `splitTds` settles invoices. When cash + TDS
  covers an invoice it moves to `tds_pending` (no reminders); staff close it to `paid` when the TDS certificate arrives.
  Unmatched after the quarter's filing date goes to the console queue. **CA to confirm** section (s.393 entry 6(iii))
  and rate (2 % or 10 %).
- **E-invoice IRN** only above ₹5 crore turnover (**CA to confirm**; dated data). Export under LUT and one invoice per
  GSTIN are later parts.

## 7. Payment provider (swappable)

- **Order** (3121, reverses answer 1971): (1) bank transfers recorded by staff, at launch; (2) e-NACH ready when paid
  switch-on opens; (3) card / UPI autopay only up to ₹15,000 a debit (RBI 2026: above that each debit needs the
  customer's approval), with a pre-debit notice at least 24 hours before; (4) US dollars through Razorpay international
  first; Stripe only if its India access is granted (invite only).
- **Interface** `PaymentProvider` in `apps/api/src/billing/providers/`: `createPaymentLink(invoice)`,
  `createMandate(profile, maxPerDebit)`, `chargeMandate(invoice)`, `cancelMandate`, `fetchPayment(ref)`,
  `verifyWebhook(rawBody, headers)`, `parseEvent`. Implementations: `bank` (staff record the receipt), `razorpay`
  (INR and USD), `stripe` (only if granted). The existing `stripe.client.ts` moves behind it or is removed with the old
  plan code (3122).
- **Keys**: environment secrets only, never in code, logs or the database. A missing key fails start-up for that
  provider only.
- **Webhooks**: one public route per provider, raw body, timing-safe signature check, 400 on a bad signature.
  Idempotent on `(provider, event_id)`. The event is a hint: the handler re-fetches the payment and checks amount,
  currency and our invoice id. The company is found only from our stored provider refs, never from metadata.
- **One price for every method** (3129): no surcharge line, no discount line for any payment method.

## 8. Company policy (settings registry, with defaults)

| Key | Default | Who changes it |
| --- | --- | --- |
| `billing.contacts` | the System Admins' work emails | `org:manage_billing` |
| `billing.po_number` | none | `org:manage_billing` |
| `billing.buy_on_the_spot` | on | `org:manage_billing` |
| `billing.auto_pay` | on when a mandate exists | `org:manage_billing` |

YukthiX policy (trial, grace, due days) is platform settings, not company settings.

## 9. Screens

**Customer**, built only from the kit:
- **One billing page** (3125): update PLT-19 `BillingScreen` in the kit first: HR, Hire and Assess at ₹96 with their
  units and quantities, buy more, lower from next month, past purchases, invoices with Pay now, payment method, no
  "plan" anywhere, no list of people. Then make it live and point 8.1 to 8.3 at it. The menu label "Plan & add-ons"
  (`yx-nav.ts:692`) becomes "Products & billing" (3115).
- Designed, to wire: PLT-40 Switch on (with price and the 30-day trial, kit change first: one-product-design.md,
  section 5), PLT-42 / 43 trial, PLT-52 removal per product.
- **Design first in the kit**: (a) the **product picker** (units, prices, the monthly total, the multi-product
  discount, "Switch to YukthiX One"); (b) **buy more / lower** dialog and the refusal with the offer; (c) **payment
  method** (bank details, e-NACH, autopay up to the limit, pre-debit notice text); (d) **billing profile** form; (e)
  **dunning banners** in the PLT-43 style.

**Staff console**: `PlansScreen` gains the product-to-module map and the discount history (design first). New, design
first: **Invoices & payments** (draft queue, issue, credit note with second person, record a bank receipt with TDS, mark
the TDS certificate received), **Dunning**, and a **Billing** tab on the company page. Old staff plan routes go (3122).

## 10. Audit, security, permissions

- **Customer keys**: `org:manage_billing` buys, lowers, adds and removes products, switches to YukthiX One, manages the
  profile and payment methods, cancels; `billing.view` reads. **Step-up** on payment-method changes, removing a
  product, switching to YukthiX One and cancelling; never while acting for someone else.
- **Staff keys** (new): `platform.billing.view`, `platform.billing.manage`; `platform.plans.manage` keeps the catalogue.
  Step-up on every money write; a second staff member for large credit notes and any discount change.
- **Money**: paise as bigint; amounts computed on the server; the price shown must match at save (else 409 "The price
  changed; check it again").
- **Concurrency**: quantity checks and writes in one transaction with a row lock on `organization_products`.
- **Audit**: `billing.product.added`, `.product.removed`, `.trial.started`, `.switched_on`, `.quantity.bought`,
  `.quantity.lowered`, `.bundle.switched`, `.profile.changed`, `.mandate.created`, `.mandate.cancelled`,
  `.invoice.issued`, `.credit_note.issued`, `.payment.recorded`, `.tds.certificate_received`, `.dunning.step`,
  `.dunning.override`; `platform.bundle_discount.scheduled`, `platform.product.changed`.
- **Notifications**: APX-A `billing.*` rows plus the pre-debit notice; candidates and employees never hear about the
  company's bill.

## 11. Parts, in build order

Part 0 is the two queued briefs; they use the names of section 2. Sizes: S about 2–3 days, M about a week.

| Part | Size | What | Needs |
| --- | --- | --- | --- |
| 0a | M | Usage-control brief: `hire` / `assess` rows, paid quantity, counters, blocks, buy on the spot, alerts, unpaid states | kit (b) first |
| 0b | M | Company-onboarding brief: products at sign-up, trial job, read-only guard, switch on; **with one-product-design.md steps 1 to 3** | 0a |
| 1 | S | Catalogue: `modules`, `standalone`, `public`; `bundle_discounts` with the rise rule; console catalogue screen; remove the old plan code, upgrade email, candidate limit and staff plan routes (3122) | console design |
| 2 | M | Entitlements: `heldModules`, `APP_NOT_HELD`, menus, Home, search, notifications, public routes; per-product trial; add / remove product; Switch to YukthiX One; **with one-product-design.md steps 4 to 9** | 1, kit (a) |
| 3 | M | Invoice engine: shared functions moved, profiles, series, monthly and yearly runs, part month, minimums, discount, GST, freeze trigger, PDF, credit notes, TDS pending, console Invoices & payments | 2 |
| 4 | M | Payments: interface, bank receipts with TDS, e-NACH, autopay up to the limit with the pre-debit notice, Razorpay (INR and USD), webhooks signed and idempotent | 3, kit (c) |
| 5 | S | Dunning job (3126 days), staff overrides, banners, `billing.*` notifications | 3, 4, kit (e) |
| 6 | S | The one billing page live (PLT-19), product picker, profile, payment method, removal per product | 2–5 |
| 7 | L | Later, each its own brief: one invoice per GSTIN, e-invoice IRN, export under LUT, referral credits, partner billing, add-on meters | when needed |

## 12. Tests (positive and negative)

- **Catalogue**: a lower discount within 90 days refused, a higher one at once; a discount in force never withdrawn; a
  company admin gets 403 on every catalogue route; Service Desk absent from the product picker.
- **Entitlements**: one test per product generated from the product-to-module map: each module's routes answer 403
  `APP_NOT_HELD` when not held and work when held; an `ended` product allows reads and export and refuses writes; a
  module switched off by the company stays off when held; company B's products never affect company A.
- **Part month and minimum**: the day maths; the first-month minimum prorated; Assess minimum 0 in a month with no
  attempt; yearly buy-more charged for the months left.
- **Trial and changes**: extra-product trial 30 days, once; a second trial refused; switch on mid-month bills the days
  left; holding 2 products gives the discount, dropping to 1 ends it next month; a user without `org:manage_billing`
  refused; step-up missing refused.
- **Invoices**: CGST + SGST same state, IGST across states, unregistered by address; numbers with no gap; a new
  financial year restarts the series; issued invoices cannot be changed; quantities shown, no names; a credit note
  above what is left refused.
- **Payments**: bad signature 400 and nothing recorded; the same event twice records one payment; a mismatched
  re-fetch refused; cash + TDS moves the invoice to `tds_pending`, the certificate closes it; no key in the repository.
- **Dunning**: each step on its day, once; no reminder for `tds_pending`; read-only allows the payroll run and payslips
  and refuses adding an employee; suspended allows export and own payslips; paying reinstates.
- **Lists**: every new company table on the `rls-isolation` list; billing tables kept on deletion; every route in its
  `endpoint-permissions.spec.ts`.
- **Walks**: billing page, product picker, buy dialog and console invoices at 1278 × 635 with no page scroll, as a
  System Admin, a finance user with `billing.view`, an HR admin without billing keys, and staff without
  `platform.billing.manage`.

## Earlier open questions: all answered on 7 Dec 2026

| Earlier question | Answer |
| --- | --- |
| 1 How are HR parts sold? | 3113: HR stays one product at ₹96, everything included. |
| 2 What is YukthiX One? | 3114: an automatic discount for 2 or more products; the name needs a brand decision. |
| 3 Wording | 3115: "Switch to YukthiX One"; never "plan". |
| 4 Assess unit | 3116, 3128: per attempt started, full price, no rollover. |
| 5 Prepaid or arrears | 3117: pay in advance. |
| 6 Recruiter seats for HR companies | 3118: yes, ₹96 a recruiter seat for every company (reverses the earlier suggestion). |
| 7 Service Desk | 3119: hidden and not charged until on the website. |
| 8 Yearly | 3120: monthly by default; yearly prepay by bank transfer, same price. |
| 9 Payment at launch | 3121: bank transfers first, e-NACH next, autopay up to ₹15,000, Razorpay for USD. |
| 10 Old plans and Stripe sync | 3122: remove; keep `plans` for the AI usage limit only. |
| 11 Extra-product trial | 3123: 30 days, once per product. |
| 12 First-month minimum | 3124: only for the days live. |
| 13 Which billing page | 3125: PLT-19, updated in the kit first. |
| 14 Due days | 3126: 7 days; reminders on the due date, +3, +7. |

**Still open**: the name "One" (brand decision, 3114). **For the CA**: TDS section and rate; SAC code; place of supply;
invoice number length and series; credit-note deadline; e-invoicing threshold; how long to keep billing records.
**For Razorpay and the lawyer**: the e-NACH limit; the RBI autopay limit and notice; terms for buy on the spot and
auto-pay.

## Not checked

- Current RBI, GST and TDS values (none asserted; all go in rule sets).
- Razorpay international, e-NACH and webhook details.
- How staff practice attempts are marked in Assess (the usage brief leaves it open).
