# Plans and billing: design note (2462 to 2465, AS-7)

Design-note writer, 7 Dec 2026. A design note only: nothing here is built. It covers the founder's parked item "plans
and apps, like Zoho One, plus billing" (compare-summary.md, section "Plans and apps, like Zoho One", 18 Nov 2026:
2462 to 2465 parked to the end; "it goes with AS-7 billing"). The rules come from spec P14
(`docs/yukthix/design/P14-billing-tenant-lifecycle.md`, YX-BILL / YX-TEN / YX-CONSOLE), D18 (one published price),
and two later founder briefs that are **queued but not built**: `docs/yukthix/briefs/usage-control-brief.md`
(4 Dec 2026: prepaid quantities, blocks, buy on the spot, unpaid states) and
`docs/yukthix/briefs/company-onboarding-brief.md` (4–5 Dec 2026: products at sign-up, trial end job, read-only guard,
switch on). This note builds on both and does not repeat them. Where sources disagree, the open questions at the end
say so, each with a suggested answer.

Anything legal or tax below is marked **CA to confirm** or **lawyer to confirm**. No rate, code or limit is to be
written into code: they go in rule sets (P07 data) or platform settings, so the CA's answer is a data change.

## What exists, and what is missing

| Exists (checked in the code) | Where | How billing uses it |
| --- | --- | --- |
| Catalogue: `products` (code, name, unit, `features[]`), dated `product_prices` (INR / USD, unit price, monthly minimum; never edited, a trigger refuses deleting one in force), `organization_products` (company × product, forced RLS) | `apps/api/prisma/schema.prisma` (models `Product`, `ProductPrice`, `OrganizationProduct`); migrations `20261012000000_platform_console`, `20261204120000_hrms_price_96` | The catalogue. Extended with app columns (section 2). Rows today: `hrms` ₹96 / $1, minimum ₹499 / $5; `service_desk` ₹999 / $10. **No `hire`, no `assess`** (the usage-control brief adds them). |
| Price rules: a rise starts at least 90 days out, a cut may start at once, a cut slotted before a planned price may not turn it into a short-notice rise; step-up; audited | `apps/api/src/platform/platform.service.ts` (`isRise`, `schedulePrice`, `withdrawPrice`, `PRICE_NOTICE_DAYS = 90`); `platform.controller.ts` (`platform.plans.manage`, `@RequireStepUp()`); e2e `apps/api/test/platform-console.e2e-spec.ts` ("plans and prices") | Reused as is. The same rule applies to the bundle discount (a smaller discount is a rise). |
| Staff console "Plans and prices" | `packages/yx-ui/src/screens/console/plans.tsx` (`PlansScreen`, `priceInput`), `console-shell.tsx` (`/staff/plans`, group Catalogue); web `apps/web/app/staff/(console)/plans` | Extended with apps, dependencies and the bundle (design first, section 9). |
| Company lifecycle trial / active / suspended / closed, 30-day trial, one extension, staff extend with reason | `platform.service.ts` (`MOVES`, `createCompany`, `extendTrial`); `organizations.lifecycle`, `trial_ends_at` | Company-level. Per-app trial is new (section 4). |
| Module switch and API gate: a switched-off module's routes answer 403 `MODULE_OFF`, data kept; People, Payroll, Compliance locked | `apps/api/src/org-structure/modules.ts` (`MODULES`, `ModuleGateInterceptor`, `modulesOff`); web `apps/web/lib/yx-modules.ts` | **The entitlement gate.** An app not held turns its modules off through the same interceptor (section 3). No second gate. |
| Settings › Billing & Account 8.1 Plan & add-ons, 8.2 Usage & caps, 8.3 Invoices & payment, read only | `apps/api/src/account/account.service.ts` (`billing`), `GET /account/billing` (`org:manage_billing` or `billing.view`, answer 1884); `packages/yx-ui/src/screens/settings/account-live.tsx`; `apps/web/lib/yx-account-pages.tsx` | Becomes read-write (section 9). |
| Old exam-app plans and Stripe: `plans` (seat / candidate / AI / proctoring limits), `organizations.plan_id`, `billing_status`, `stripe_customer_id`; Stripe webhook (signed, raw body) syncing status; invoices read from Stripe | `apps/api/src/billing/` (`plans.service.ts`, `billing-checkout.service.ts`, `stripe.client.ts`, `stripe-webhook.controller.ts`, `quota.service.ts`, `usage.service.ts`); answer 1971 removed the checkout and portal routes | Not built on (the usage brief says so too). Stripe moves behind the payment interface for USD only; `plans` keeps only the AI-credit hard limit until fair-use meters replace it (open question 10). |
| One GST invoice engine (staffing desk and projects): paise as bigint, `gstSplit` (CGST + SGST half each, odd paisa to SGST; IGST inter-state), `creditProblem`, `splitTds`, `eInvoiceState`, `ageingBucket`, `nextReminder`, `financialYear`; a series per GSTIN per financial year (`number` ≤ 16 characters, CGST r.46(b)); credit notes against an invoice; receipts with TDS; invoice PDF from rule set `GST.INVOICE_R46`; GST state codes from rule set `GST.STATE_CODES` | `apps/api/src/staffing/billing-rules.ts`, `staffing-rules.ts`, `billing.service.ts` (`supplierState`, `taxes`, `nextNumber`, `credit`), `invoice-pdf.ts`; tables `staffing_invoice_series`, `staffing_invoices`, `staffing_receipts` | **Reuse the pure functions and the PDF builder** (move them to `packages/shared/src/billing/` in part 4, staffing imports them from there). New tables, not the staffing ones: those are the company's own invoices to its clients; YukthiX's invoices to the company must never show in its staffing desk. |
| Usage alerts at 80 % / 100 %, de-duplicated per company, dimension, threshold, month | `quota.service.ts`, table `billing_notices` | Reused for the per-app quantity alerts (the usage brief step 7). |
| Kept statutory records on company deletion (8 years at least), certificate | `company_statutory_tables()` (migration `202617z0000214_company_retention`), `purge_company`, `company-deletion.service.ts` | YukthiX's own invoices, credit notes, payments go in this list: they are YukthiX's tax records and outlive the company (section 2). |
| Customer kit designs | `platform-a/integrations.tsx` `BillingScreen` (PLT-19: plan & add-ons, usage, invoices with Pay now, billable people); `platform-b/growth-screens.tsx` `SwitchOnCard` (PLT-40, live for modules), `TrialExtensionDialog` (PLT-42), `TrialReadOnlyScreen` / `Phone` (PLT-43), `CancellationFlow` / `CancellationConfirm` (PLT-52), `ReferralScreen` (PLT-53), `PayoutReadinessScreen` (PLT-54); `portals/console-finance.tsx` `ExportBillingScreen` (YX-14); `portals/partner.tsx` `PartnerBillingScreen` | All designed, none live except the PLT-40 module card (`design-live-guard.known.json` lists them). Made live in parts 5 and 7. |

**Missing** (nothing in code): apps and bundles in the catalogue, app dependencies, per-app trial, paid quantity and
purchases (usage brief), invoices of YukthiX to companies, credit notes, payments, mandates, an Indian gateway,
webhook idempotency (the Stripe handler is idempotent by state only, and trusts `metadata.organizationId` first),
dunning job, console invoice and dunning queues, the customer app picker and payment-method screens, the `billing.*`
notifications of APX-A (no code emits `billing.invoice.issued` or `billing.payment.failed` today).

## 1. Decisions this note follows

- **One price list, public, no tiers** (D18, YX-BILL-01 / 14; brand guidelines: never "tiers", "premium",
  "upgrade"). A product (app) has exactly one price per unit and a monthly minimum. Prices are data, set in the
  console, never in code (founder 18 Nov 2026).
- **Prepaid quantity per product** (usage brief, founder 4 Dec 2026): the company pays in advance for a number of
  units; use over it is refused; an admin buys more on the spot, charged for the days left in the month; lowering
  starts next month. Nothing already running is ever stopped.
- **Billing starts at go-live** (YX-BILL-12); trial 30 days, no card, no number limits, feature limits only
  (YX-TEN-08, onboarding brief); one 14-day extension.
- **Add = at once, prorated; remove = at the end of the paid month** (YX-BILL-06). Price rise 90 days' notice, cut at
  once (YX-BILL-13, founder 8 Oct 2026).
- **Unpaid bill** (usage brief step 10, site fine print): reminder 7 days before due, 15 days' grace with full use, 15
  days read-only (payroll still runs), then suspended; export always allowed; employees keep payslips, Form 16 and
  letters (YX-TEN-02); staff override with reason and expiry (YX-TEN-06).
- **GST tax invoices**, corrections only by credit note (YX-BILL-04); card and bank data only at the gateway
  (YX-BILL-05).

## 2. Data model

### Platform tables (no `organization_id`; the catalogue exemption of `products`, P07 YX-STAT-10)

- `products` (exists) gains: `kind` (`app` | `bundle`), `modules text[]` (ids from `MODULES` in `modules.ts` that
  the app unlocks), `requires text[]` (product codes it needs; "HR apps need People"), `includes text[]` (bundle
  only: the product codes it covers), `standalone boolean` (can be the company's only product: Hire, Assess,
  Service Desk), `public boolean` (shown on the site and in the app picker), `position int`. A check refuses a
  dependency cycle and a bundle inside a bundle (one SQL function used by the console and a constraint trigger).
- `bundle_discounts`: `valid_from` date, `min_products int`, `discount_bp int` (basis points), reason, created by /
  at; unique `(min_products, valid_from)`. Same rules as `product_prices`: no UPDATE (REVOKE), no DELETE once in
  force (trigger); a **lower** discount is a price rise (90 days' notice, `isRise` extended).
- `billing_invoice_series`: YukthiX's GSTIN, financial year (`2027-28`), prefix, `next_number`,
  `next_credit_number`, version. Unique `(gstin, financial_year)`. As `staffing_invoice_series`, but YukthiX's own.
- `billing_webhook_events`: provider, `event_id` (unique with provider), type, received at, processed at, result
  (`applied` / `ignored` / `failed`), error. **No payload with card or bank data**; only the ids we need. No
  `organization_id` column (the company is resolved from our own stored provider refs, section 7).
- Rule sets (P07 data, `rule_sets`), values set and dated by the CA or lawyer, never in code:
  `GST.SAAS_SUPPLY` (GST rate and SAC for YukthiX's subscription; **CA to confirm**: SAC 998314 or another code in
  heading 9983 / 9973, rate 18 % as commonly applied); `GST.STATE_CODES` and `GST.EINVOICE_WINDOW` (exist);
  `GST.CREDIT_NOTE_LIMIT` (last day a credit note may reduce output tax for a financial year; **CA to confirm**);
  `RBI.RECURRING` (no-AFA limit per debit, pre-debit notice hours; **lawyer to confirm**, section 7).
- Platform settings (YukthiX policy, `platform-settings.ts`, with defaults): trial days (30), extension days (14),
  app trial days (14), invoice due days (7), grace days (15), read-only days (15), data kept after suspension (90,
  P14 Q5), large-credit-note threshold needing a second staff member (₹10,000), YukthiX's GSTIN and address.

### Company tables (all: `organization_id`, forced RLS `tenant_isolation`, an `(organization_id, id)` key, **on the `rls-isolation` list**)

| Table | Columns that matter | Notes |
| --- | --- | --- |
| `organization_products` (exists) | + `status` (`trial` / `live` / `ending`), `trial_ends_at`, `live_from` (billing starts, YX-BILL-12), `paid_quantity`, `next_quantity` (lowered, from the 1st), `ends_on` (removed at month end), `via_bundle` (the bundle code when held through One), `version` | The usage brief's "paid quantity on the company's product" lives here; part 0 builds it with these names. |
| `product_quantity_changes` | product, kind (`switch_on` / `purchase` / `lower` / `staff_set` / `bundle_switch`), from, to, effective from, unit price (paise) and the price row id, days charged / days in month, amount (paise), by, reason, `invoice_id` (set when billed) | Append-only (no UPDATE except `invoice_id` once, by a trigger check). The usage brief's purchase record. |
| `billing_profiles` | legal entity, legal name, GSTIN (null = unregistered), address, state code, PO number, billing contact emails, currency, expected TDS section, `is_default` | One per company at first; one per GSTIN later (YX-BILL-19). |
| `billing_invoices` | profile, series, kind (`invoice` / `credit_note`), `credit_of`, number (≤ 16), status (`draft` / `issued`), period, invoice date, due on, supplier GSTIN and state, place of supply, `supply_type` (`domestic` / `export_lut`), currency, exchange rate, taxable, CGST, SGST, IGST, total, paid, TDS settled, `payment_state` (`due` / `part_paid` / `paid` / `written_off`), IRN and ack (when e-invoicing applies), issued by / at, version | Money in paise (bigint). Once issued, a trigger refuses UPDATE of any money, party or number column and any DELETE (as `product_prices`). Drafts carry no number. |
| `billing_invoice_lines` | invoice, product code, kind (`month` / `purchase` / `minimum` / `discount` / `addon` / `credit`), description, SAC, quantity (hundredths), rate (paise), amount, `quantity_change_id`, `entity_split jsonb` (later, J15b) | |
| `billing_payments` | provider (`bank` / `razorpay` / `stripe`), provider ref (unique per provider), received on, amount, TDS, currency, method label (masked: "UPI Autopay", "card ending 4242"), status, recorded by (staff, for bank) | |
| `billing_allocations` | payment, invoice, cash, TDS | `splitTds` reused. |
| `billing_mandates` | provider, provider mandate / subscription id, kind (`upi_autopay` / `card` / `enach`), status, maximum per debit, created by, authorised at, revoked at | Tokens and ids only (YX-BILL-05). |
| `billing_dunning_events` | invoice, step (`reminder` / `due` / `grace_ends` / `read_only` / `suspended` / `reinstated`), at, by (null = the job), override (`pause` / `extend` / `step`), reason, expires | YX-TEN-06 overrides are rows here. |

- `organizations.billing_status` (exists, Stripe values today) is reused with `ok` / `grace` / `read_only` /
  `suspended` (a migration maps the old values; no real company data exists, answer 3112). It is **not**
  `lifecycle`: an unpaid suspension must not block employees' own payslips or the admin's export, which a lifecycle
  suspension (sign-in off) would.
- **Support sessions**: none of these tables is in `support_session_excluded`; staff read billing through the
  console's audited platform context (YX-CONSOLE-01), not through a support session.
- **Stored files**: no file column. Invoice PDFs are built on request from the frozen rows (as the staffing PDF), so
  nothing goes in `stored-files.ts`. If a later part stores PDFs, its `file_ref` goes in `STORED_FILE_COLUMNS`.
- **Company deletion**: `billing_invoices`, `billing_invoice_lines`, `billing_payments`, `billing_allocations` go in
  `company_statutory_tables()` (group "tax records", kept the statutory years, 8 by default; **CA to confirm** the
  GST record period, CGST s.36). The rest cascade with the company.

## 3. Apps, bundles and entitlements

- **Catalogue rows** (data, seeded by a migration, prices set later in the console): the founder's draft list
  People (base), Time, Payroll, Hire, Assess, Performance, Helpdesk, Engage & Learn, Expenses, Visitors & contract
  labour, plus Service Desk (exists). Each app row lists its `modules` (e.g. Time → `time`; Visitors & contract labour
  → `visitors`, `contract`) and `requires` (every HR app requires People; Hire, Assess, Service Desk require
  nothing). `hrms` ("YukthiX HR") becomes a `bundle` that `includes` every HR app, so today's companies and prices
  keep working unchanged. Which apps are `public` with their own price at launch is open question 1.
- **YukthiX One**: holding the products listed for One gives the `bundle_discounts` rate on each line (YX-BILL-01:
  automatic, never asked for). "Switch to One" adds the missing products in one step (prorated, section 5). Exact
  meaning: open question 2.
- **What a company may use** = modules of its held apps (trial or live, not ended), minus the modules it switched off
  itself. One function `heldModules(tx, org)` next to `modulesOff`; `ModuleGateInterceptor` refuses a module of an
  app not held with `403 APP_NOT_HELD` ("Time & Leave is not part of your plan. Your System Admin can add it in
  Settings › Billing & Account."); the same 15-second cache, cleared on any change. The locked flag stays for
  People / Payroll / Compliance **inside** a held app: they cannot be switched off by the company, but they are off
  when their app is not held.
- **Everywhere else follows the same function**: menu and rail (`apps/web/lib/yx-modules.ts` reads it from
  `GET /org/modules`), Home tiles, global search (results of an unheld module are dropped server-side), notifications
  (events of an unheld module are not delivered; statutory ones never suppressed, YX-NTF-14), reports and the public
  API (same gate). Data is kept when an app ends.
- **Dependencies**: adding an app adds what it requires (shown in the price before confirming); removing People while
  Time is held is refused with the list; a dependency's end date is never before its dependants'.
- **Trial features** (onboarding brief): live bank files, statutory filings, partner add-ons, bulk SMS / WhatsApp are
  refused per app in trial with the PLT-40 card.

## 4. Seats, quantities, proration

- **Units** (usage brief): HR apps per active employee (and leavers to the month end of their last working day;
  consultants paid in the month, YX-BILL-10); Hire per recruiter seat (hiring managers and interviewers free);
  Assess per test attempt started, held at invitation; Service Desk per agent (`desks.service.ts` `seatCost`). Each
  counter is one tested function the usage brief builds. A bundle's quantity is the employee count; products in the
  bundle with another unit (attempts) keep their own quantity.
- **Part month** (one function `partMonth(unitPaise, qty, from, monthEnd)`, in `packages/shared/src/billing/`): unit
  price × quantity × days left (the purchase day counted) ÷ days in the month, half up to the paisa. Tested on the 1st,
  the 15th, the last day, a 28- and 29-day February, and the IST day boundary.
- **Price used**: the price in force on the 1st of the billing month for that whole month (a rise has 90 days'
  notice, so no month is split by a price change); a mid-month purchase uses the same row.
- **Monthly minimum** per product (YX-BILL-14): month line = max(quantity × price, minimum); in the first month after
  go-live the minimum is prorated by days live (open question 12). A product with 0 units and not live costs 0
  (Assess minimum only in a month with an attempt, YX-BILL-14).
- **Invoice timing**: on the 1st (IST) one invoice per billing profile: this month's lines in advance (quantity on the
  1st, after any lowering) plus last month's mid-month purchases in arrears. No true-up: use cannot exceed what was
  paid for.

## 5. Trials, adding, removing, cancelling, dunning

- **Company trial** as YX-TEN-08 and the onboarding brief (job, read-only, deletion). **App trial** for a live company
  adding an app: once per app, the app-trial days (14), no card, features limited as in a trial, then the app ends
  unless switched on (open question 11). `organization_products.status = trial` with its own `trial_ends_at`.
- **Switch on** (PLT-40): sets `live_from` today and the paid quantity (default: today's count), writes a
  `switch_on` change with the part-month amount. Only `org:manage_billing`; others see who can.
- **Add an app or switch to One**: at once, part-month lines for the rest of the month, dependencies added, the
  bundle discount from the day the company qualifies.
- **Buy more / lower** (usage brief): buy at once; lower from the 1st, never below the count in use on the 1st, no
  refund.
- **Remove an app** (PLT-52 cancellation flow with its reasons): `ends_on` = month end; the app stays usable until
  then; then its modules go off, data kept; the company's last product ending is the cancellation path (YX-TEN-03:
  30 days read-only with full export, deletion, certificate). Removing an app that leaves the bundle ends the discount
  from the next month.
- **Dunning job** (daily, IST, idempotent by invoice and step, a row in `billing_dunning_events` before any email):
  reminder 7 days before due, due, grace 15 days with full use, `billing_status = read_only` for 15 days, then
  `suspended`; payment of all overdue invoices reinstates at once (`reinstated`). **Read-only** reuses the onboarding
  brief's guard and allows a payroll run, its approval and payslips (founder, 4 Dec 2026); **suspended** allows only
  sign-in to billing, export, pay now, and every person's own payslips, Form 16 and letters. Candidates see only the
  neutral wording. Staff overrides (pause, extend, move a step, payment plan) carry a reason and an expiry and are
  shown to the company's admins.

## 6. Invoices and credit notes with GST

- **Parties**: supplier = YukthiX's GSTIN and state (platform setting); recipient = the billing profile. **Place of
  supply** for a registered business = the recipient's state from its GSTIN; for an unregistered one = its address
  state (**CA to confirm**, IGST Act s.12). Same state → CGST + SGST, else IGST (`gstSplit`). Rate and SAC from
  `GST.SAAS_SUPPLY` on the invoice date.
- **Numbering**: consecutive per GSTIN per financial year, ≤ 16 characters, separate credit-note counter
  (`nextNumber` pattern with a row lock, so two issues never take one number and no gap is left by a rollback). The
  financial year's series is opened by the billing run, never by a person on 1 April.
- **Issue**: the monthly run drafts; an anomaly (total up or down more than 30 % on last month, a profile without
  GSTIN where last month had one, a negative line) sends the draft to the console queue; otherwise it issues itself
  (P14 flow 2). Issued = frozen (trigger). PDF from the r.46 field list (`GST.INVOICE_R46`, reused) with the
  YukthiX name, both GSTINs, place of supply, SAC, tax split, the bank and virtual account details.
- **Credit notes** only (YX-BILL-04): against one invoice, never more than what is left (`creditProblem`), with a
  reason; GST at the original invoice's rate and supply; refused after `GST.CREDIT_NOTE_LIMIT` for that year (then a
  financial-only adjustment, CA's call). Above the platform threshold, a second staff member approves (as nudges and
  customer-success messages do).
- **TDS by the customer**: a company paying YukthiX may deduct TDS (likely s.194J or s.194C; **CA to confirm** the
  section and rate). A payment records cash + TDS; `splitTds` settles invoices; the invoice is paid when cash + TDS
  covers it. The TDS amount stays "awaiting 26AS" until staff confirm it in the console (the staffing
  `tds26asPaise` pattern); unmatched after the quarter's filing date goes to the console queue.
- **E-invoice IRN** only while YukthiX's turnover requires it (YX-BILL-20, threshold held as dated data; **CA to
  confirm**). Export invoices under LUT (YX-BILL-16 / 17) and one invoice per GSTIN (YX-BILL-19) are later parts.

## 7. Payment provider (swappable)

- **Interface** `PaymentProvider` in `apps/api/src/billing/providers/`: `createCustomer`, `createPaymentLink(invoice)`
  (hosted page: UPI, card, net banking; YukthiX never sees card data), `createMandate(profile, maxPerDebit)`,
  `chargeMandate(invoice)`, `cancelMandate`, `fetchPayment(ref)`, `verifyWebhook(rawBody, headers)`,
  `parseEvent`. One implementation per provider; the company's currency picks it (INR: the Indian provider; USD:
  Stripe, the existing `stripe.client.ts` moved behind the interface). Candidates for INR: **Razorpay** (P14 Q3
  decision), Cashfree, Stripe India; the choice is one config value plus one adapter. **Bank transfer** is a provider
  too (`bank`): staff record the receipt; a virtual account per company (YX-BILL-15) comes with the adapter that
  supports it.
- **Keys**: environment secrets only (as `STRIPE_WEBHOOK_SECRET` today), test keys outside production, never in code,
  logs or the database. A key missing in production fails start-up for that provider only.
- **Webhooks**: one public route per provider, raw body (as the Stripe route in `main.ts`), signature checked with a
  timing-safe compare, 400 on a bad signature. **Idempotent**: insert `(provider, event_id)` into
  `billing_webhook_events` first; a duplicate is 200 and does nothing. The event is a hint only: the handler
  **re-fetches the payment from the provider** and checks amount, currency and our invoice id before recording it.
  The company is found only from our stored provider refs (customer, order, mandate), never from metadata alone
  (the current Stripe handler trusts `metadata.organizationId` first; fixed in part 5). Out-of-order events are safe:
  states only move forward.
- **Recurring debits** (RBI e-mandate rules, **lawyer to confirm** current values in `RBI.RECURRING`): additional
  factor authentication at mandate set-up; debits above the no-AFA limit need AFA each time (YX-BILL-15 offers UPI
  Autopay below ₹15,000 a month); a pre-debit notice at least 24 hours before each debit, with the amount and an
  opt-out link; the customer can cancel a mandate at any time from the app and at their bank. e-NACH (bank mandate)
  follows NPCI rules, not the card / UPI e-mandate ones. The 2 % bank-rail discount (YX-BILL-15) is a discount line,
  never a card surcharge.

## 8. Company policy (settings with defaults, settings registry)

| Key | Default | Who changes it |
| --- | --- | --- |
| `billing.contacts` | the System Admins' work emails | `org:manage_billing` |
| `billing.po_number` | none (printed on invoices when set) | `org:manage_billing` |
| `billing.buy_on_the_spot` | on (off = buy only from Settings, the refusal names who can) | `org:manage_billing` |
| `billing.auto_pay` | on when a mandate exists | `org:manage_billing` |
| `billing.invoice_split` | `company` (later: `legal_entity`, YX-BILL-19) | `org:manage_billing` |

YukthiX policy (trial, grace, due days and the rest) is platform settings (section 2), not company settings.

## 9. Screens

**Customer (Settings › Billing & Account)**, built only from the kit:
- Live today, read only: 8.1, 8.2, 8.3 (`account-live.tsx`). The designed full page is PLT-19 `BillingScreen` (plan &
  add-ons, usage, invoices with Pay now, billable people); open question 13 picks one.
- Designed, to wire: PLT-40 Switch on (with the price now), PLT-42 / 43 trial, PLT-52 cancellation (per app),
  PLT-53 referral (later part), PLT-54 payout readiness (payroll part).
- **Design first in the kit** (none exists): (a) the **app picker**: apps with unit, price, what each needs, One vs
  separate with the monthly total before confirming, "Switch to One"; (b) the **buy more / lower** dialog and the
  refusal message with the offer (the usage brief needs it first); (c) **payment method**: mandate set-up, status,
  cancel, pre-debit notice text; (d) **billing profile** form (GSTIN check with the PAN, address, state, PO,
  contacts; the tenant wizard's `GSTIN` pattern reused); (e) the **dunning banners** (grace, read-only, suspended)
  in the PLT-43 style.

**Staff console**: `PlansScreen` gains apps (modules, requires, public), the bundle and its discount history (design
first). New, design first: **Invoices & payments** (draft queue with anomalies, issue, credit note with second
person, record a bank receipt with TDS, 26AS confirmation), **Dunning** (companies by step, override with reason and
expiry), and a **Billing** tab on the company page (products, quantities, purchases, invoices, mandate status, never
HR data). `ExportBillingScreen` (YX-14) and `PartnerBillingScreen` wait for their parts.

## 10. Audit, security, permissions

- **Customer keys**: `org:manage_billing` buys, lowers, adds and removes apps, switches to One, manages the profile and
  payment methods, cancels; `billing.view` reads (answer 1884). **Step-up** on payment-method changes, removing an
  app, switching to One and cancelling; never while acting for someone else (`ownSession`, as `/account/exports`).
  Buy on the spot needs no step-up (the amount is shown, it is audited, and lowering undoes it next month).
- **Staff keys** (new, `staff-roles.service.ts`): `platform.billing.view`, `platform.billing.manage` (issue, credit
  note, record payments, dunning overrides); `platform.plans.manage` keeps the catalogue. Step-up on every money
  write; second staff member for large credit notes and for any discount change.
- **Money**: paise as bigint end to end, never floats; amounts computed on the server only; a request's price is
  recomputed and must match what the screen showed (else 409 "The price changed; check it again").
- **Concurrency**: quantity checks and writes in one transaction with a row lock on `organization_products`
  (two admins buying, two joiners for the last place); invoice numbers under the series row lock.
- **Audit** (`AuditService.recordIn`, amounts allowed, never card or bank data): `billing.app.added`,
  `.app.removed`, `.trial.started`, `.switched_on`, `.quantity.bought`, `.quantity.lowered`, `.bundle.switched`,
  `.profile.changed`, `.mandate.created`, `.mandate.cancelled`, `.invoice.issued`, `.credit_note.issued`,
  `.payment.recorded`, `.dunning.step`, `.dunning.override`; `platform.bundle_discount.scheduled`, `.app.changed`.
  Company-affecting staff actions are shown to the company's admins (YX-CONSOLE-02).
- **Notifications**: the APX-A `billing.*` rows (`invoice.issued`, `payment.received`, `payment.failed`,
  `grace.ending`, `subscription.suspended`, `trial.ending`) plus the pre-debit notice; candidates and employees never
  hear about the company's bill.

## 11. Parts, in build order

Part 0 is the two queued briefs (usage control, company onboarding); they must use the table and column names of
section 2 so nothing is built twice. Sizes: S about 2–3 days, M about a week, L about two weeks.

| Part | Size | What | Needs |
| --- | --- | --- | --- |
| 0a | M | Usage-control brief: `hire` / `assess` catalogue rows, paid quantity, counters, blocks, buy on the spot (`product_quantity_changes`), alerts, unpaid states | kit (b) first |
| 0b | M | Company-onboarding brief: products at sign-up, trial job, read-only guard, switch on | 0a |
| 1 | S | Catalogue: app columns, app and bundle rows, `bundle_discounts` with the rise rule, dependency check; console Plans with apps and bundle; old Stripe sync removed, `plans` kept for AI credits only | console design |
| 2 | M | Entitlements: `heldModules`, `APP_NOT_HELD` in the module gate, menu, Home, search, notifications, API; dependencies; per-app trial; add / remove app; switch to One | 1, kit (a) |
| 3 | M | Invoice engine: shared pure functions moved, billing profiles, series, monthly run, part month, minimums, discounts, GST, issue, freeze trigger, PDF, credit notes, console Invoices & payments, statutory-records list | 2 |
| 4 | M | Payments: provider interface, bank receipts with TDS and 26AS, Indian gateway adapter (payment links, mandates, pre-debit notice), Stripe moved behind it, webhooks signed and idempotent | 3, kit (c) |
| 5 | S | Dunning job, staff overrides, banners, `billing.*` notifications | 3, 4, kit (e) |
| 6 | S | Customer screens live: billing page (open question 13), app picker, profile, payment method, cancellation per app | 2–5 |
| 7 | L | Later, each its own brief: one invoice per GSTIN (YX-BILL-19), e-invoice IRN (20), export under LUT and FIRC (16 / 17), referral credits (21), partner billing (P16), add-on meters (YX-BILL-07 / 08), payout readiness (18) | when needed |

Parts 1–6: about 4 weeks of one builder, close to the founder's "3–4 weeks"; 0a and 0b come before.

## 12. Tests (positive and negative)

- **Catalogue**: an app with a cycle in `requires` refused; a bundle in a bundle refused; a lower discount within 90
  days refused, a higher one at once; a discount in force never withdrawn; a company admin gets 403 on every catalogue
  route.
- **Entitlements**: each app's routes answer 403 `APP_NOT_HELD` when not held and work when held (one test per app,
  generated from `MODULES`); the menu, search and notifications of another app are absent; data written while held is
  intact after the app ends and back when re-added; removing People while Time is held refused; a module the company
  switched off stays off when its app is held; company B's apps never affect company A (RLS).
- **Part month and minimum**: the day maths (1st, 15th, last day, February 28 / 29, 23:59 IST); minimum applied, not
  applied, prorated in the first month; Assess minimum 0 in a month with no attempt.
- **Trial and changes**: app trial once per app, the second refused; switch on mid-month bills the days left; add an
  app bills at once; remove keeps it to month end; switching to One adds the missing apps and the discount; a user
  without `org:manage_billing` refused everywhere; step-up missing refused; acting for someone else refused.
- **Invoices**: Karnataka → Karnataka CGST + SGST, Karnataka → Maharashtra IGST, unregistered recipient by address;
  numbers consecutive with no gap after a failed issue; two issues at once get two numbers; a new financial year
  restarts the series; an issued invoice cannot be updated or deleted (database refuses as the app role); a credit note
  above what is left refused; a large credit note without a second staff member refused; the PDF carries every r.46
  field.
- **Payments**: a webhook with a bad signature 400 and nothing recorded; the same event twice records one payment; an
  event whose re-fetched amount or currency differs is refused; an event for an unknown customer ref ignored, not
  matched by metadata; cash + TDS settles an invoice; a partial payment leaves it part paid; no key in the repository
  (a grep test for key patterns).
- **Dunning**: each step on its day, once (job run twice changes nothing); read-only allows the payroll run and
  payslips and refuses adding an employee; suspended allows export and own payslips and refuses the rest; paying
  reinstates at once; a staff pause holds the schedule until it expires; candidates see the neutral wording.
- **Lists**: every new company table is on the `rls-isolation` list; `company-deletion` passes with the billing tables
  kept as statutory records; every new route is in its `endpoint-permissions.spec.ts`.
- **Walks**: the billing page, app picker, buy dialog and console invoices at 1278 × 635 with no page scroll, as a
  System Admin, a finance user with `billing.view`, an HR admin without billing keys, and a staff member without
  `platform.billing.manage`.

## Open questions for the founder

1. **How are the HR apps sold?** The site promises "₹96 a person. Everything included" and that Recruit, performance,
   expenses and timesheets are "part of the ₹96"; the brand says never tiers or upgrades; 18 Nov asks for à la carte
   apps. Suggested: build the mechanism for both; at launch keep HR as one product at ₹96 (the `hrms` bundle) and sell
   à la carte only the standalone apps (Hire, Assess, Service Desk); separate HR app prices can be added later in the
   console with no code. *Checked: `apps/site/app/pricing/page.tsx` lines 21–22, `apps/site/lib/switch.ts` line 27,
   `BRAND-GUIDELINES.md` lines 44 and 125, DB rows `hrms` and `service_desk` only.*
2. **What is YukthiX One?** Suggested: holding all products (HR, Hire, Assess, Service Desk), with the automatic
   bundle discount of YX-BILL-01, not a separate per-employee price, because Assess is paid per attempt and Hire per
   recruiter. *Checked: P14 YX-BILL-01, compare-summary line 336 ("a One discount"), site `PRODUCTS` units in
   `apps/site/lib/price.ts`.*
3. **"Upgrade to One" wording.** Suggested: "Switch to One"; the brand list forbids "upgrade". *Checked:
   `BRAND-GUIDELINES.md` line 125.*
4. **Assess unit: per attempt or per candidate-minute?** 18 Nov says "per candidate/minute"; the site and the 4 Dec
   brief say per attempt started. Suggested: per attempt started; minutes only for a live-proctor add-on later.
   *Checked: `apps/site/lib/price.ts`, usage-control brief table; `usage.service.ts` counts minutes for the old plans
   only.*
5. **Prepaid quantity or count in arrears?** P14 Q1 counts actives and bills in arrears; the 4 Dec brief and the site
   use a prepaid number with buy on the spot. Suggested: prepaid (the later decision); P14's counting rules only decide
   who uses a place. *Checked: usage-control brief "Why", site fine print "How the numbers work", P14 Q1.*
6. **Does a company with HR pay for recruiter seats?** Suggested: no. HR includes the Hiring module (site promise);
   the Hire product is for companies that buy hiring alone. *Checked: `switch.ts` line 27, `modules.ts` (Hiring is an
   HR module), `desks.service.ts` `seatCost` ("Free: HR desk inside YukthiX HR", the same idea for the helpdesk).*
7. **Service Desk** is in the catalogue (₹999 / agent) but not on the site. Suggested: keep it, `public = false` until
   it launches. *Checked: migration `20261012000000_platform_console`, site `PRODUCTS`.*
8. **Annual plans?** P14 Q3 has an annual discount; the site says "There is no yearly lock-in." Suggested: monthly only
   at launch; annual prepay later as data. *Checked: P14 Q3, site fine print "Changing your numbers".*
9. **Payment at launch.** Answer 1971 removed self-serve checkout; P14 Q3 chose Razorpay. Suggested: part 4 starts with
   bank transfer recorded by staff (as the brief's "staff mark an invoice unpaid"), the Razorpay adapter before public
   launch, Stripe only for USD. *Checked: `billing.controller.ts` comment (1971), usage-control brief step 10.*
10. **Retire the old plans and Stripe sync?** Suggested: remove the Stripe subscription sync and plan picker code;
    keep `plans` only for the AI-credit hard limit until fair-use meters replace it. *Checked: answer 3112 (no real
    company data), `quota.service.ts` (AI credits is the only hard block), `organizations.plan_id` is required.*
11. **App trial for a live company.** Suggested: 14 days, once per app, no card. *Checked: `extendTrial` and
    `trial_ends_at` are company-level only; `organization_products` has no trial column.*
12. **Minimum in the first month.** Suggested: prorate the minimum by days live, so switching on the 25th is not ₹499
    for six days. *Checked: `productMonthly` in `apps/site/lib/price.ts` applies a whole-month minimum; no proration
    code exists.*
13. **Which billing page is the design?** Suggested: make PLT-19 `BillingScreen` live (it has Pay now and billable
    people) and point the live 8.1–8.3 pages at it, so there is one page; its Sandbox tab shows only when P15 is
    built. *Checked: `design-live-guard.known.json` ("platform-a: BillingScreen"), `account-live.tsx` header.*
14. **Invoice due days.** Suggested: 7 days after the invoice date (the 8th for the 1st's invoice), a platform
    setting. *Checked: no due-date rule in P14 §5 or the site fine print.*

**For the CA**: SAC and GST rate for the subscription; place of supply for unregistered customers; TDS section and rate
customers will deduct; credit-note time limit; e-invoice threshold for YukthiX; GST record-keeping years.
**For the lawyer**: current RBI e-mandate no-AFA limit and pre-debit notice rules; terms of service for buy on the
spot and auto-pay.

## Not checked

- Current RBI, GST and TDS values (none asserted; all go in rule sets for the CA or lawyer).
- Razorpay, Cashfree and Stripe India API details (mandate flows, virtual accounts, webhook signature headers).
- Whether `staffing_invoices` and the other staffing billing tables are on the `rls-isolation` list (not found by
  name there; may be covered by a generic check).
- The web menu entries (`apps/web/lib/yx-nav.ts`) for the new console and Settings pages (`yx-modules.ts` reading
  `GET /org/modules` was checked).
- Sign-up's product list (the onboarding brief says `DirectoryService.signUp` creates `hrms` only; not re-read).
- How staff practice attempts are marked in Assess (the usage brief leaves it as a question).
