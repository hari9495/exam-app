# Zoho Expense: hands-on settings notes (14 Dec 2026)

View only, in a test organisation the founder logged into. Nothing was saved, added, enabled or deleted. No employee or personal data was copied. Settings pages only.

## Settings menu
- Organisation: profile, branding (custom domain, light/dark pane, accent colour), departments, AI control centre, subscription.
- Users and roles: users; roles Admin (everything), **Approver** (submit and approve reports, no settings), **Submitter** (submit only), plus custom roles.
- Taxes: GST groups 0/5/12/18/28/40 and IGST 0/5/12/18/28/40; tax exemptions; GST settings.
- Currencies: INR base plus CAD, CNY, EUR, GBP, USD; automatic live exchange rates (can be turned off for manual rates).
- **Policies**: one default policy, more can be added (see sub-pages).
- **Approval groups**.
- Reporting tags; PDF templates (expense report PDF grouped by category or by date, standard default); email templates; **SMS notifications** (report submitted to approver, approved, rejected, **approval reminder 2 days before due date**); WhatsApp notifications; web tabs.
- Automation: **report automation** (auto-create reports on a schedule for all expenses, for each corporate card, for each trip; users submit automatically or by hand), workflow rules, actions, logs, schedules.
- **Categories** (expense accounts with ledger account codes: air travel, automobile, fuel/mileage, IT and internet, lodging, meals and entertainment, office supplies, parking, telephone, others...) and **expense types**.
- Merchants (track spend per merchant, spot oddities); customers; projects (from Zoho Projects); **paid-through accounts** (petty cash, bank accounts, director's loan).
- Module settings: trips, expenses, reports, advances, **petty cash accounts**; custom modules; developer space (signals, widgets, incoming webhooks, connections, API usage); backups; export templates.

## Expenses preferences
- **Auto-scan uploaded receipts**, with mapping of scanned fields to expense fields.
- Automatic currency conversion; reimbursable by default.
- **Expense expiry period** (N days) with a warning before expiry; reminders for unreported expenses (weekly).
- Corporate cards: auto-match or create expenses from card transactions; allow editing the amount on personal-card expenses; turn a corporate card into a user-paid card so the owner can claim.
- Sub-tabs: fields, page layouts.

## Reports preferences
- Auto report number (prefix, start); **automatic report name**; PDF templates; **custom statuses**.
- Submission: **last day of the month for submission**; attach documents after submission; email the approver; attach report PDF; copy the submitter; terms and conditions.
- Approval: **reason required when an approver edits an expense**; approver can reject single expenses in a report; allow or block approving own reports; **report due for approval within N days**, reminder near the due date; **no recall once any approver has approved**; notifications on approve / reject / reimbursed / comment.
- Chatlets (comment threads) for admins and approvers or all users.
- Sub-tabs: fields, approvals, links and buttons, **report types**, validation rules.

## Trips preferences
- Trip number; **only expenses within the trip dates**; **create an advance for the trip budget on approval**; block reports for cancelled trips.
- **Travel profile required** to create trips.
- **Trip allowance auto-created** from trip length and the default per diem rate, added to the report.
- Other travellers can link their reports and advances to the trip; custom statuses; approve own trips; notifications.
- Sub-tabs: fields, approvals, page layouts, links and buttons.

## Advances preferences
- Custom statuses; email the approver; terms; chatlets. Sub-tabs: fields, approvals, links and buttons, validation rules.

## Petty cash accounts
- Funds set aside for office supplies, local travel and similar; track spending, top-ups and withdrawals; named account owners.

## Sub-tabs (second pass)
- Custom domain for the expense app (add, verify, certificate).
- Taxes: tax rates, **tax exemptions** (reason list), GST settings.
- **Expense types** grouping categories by purpose (food, lodging, air travel, rental, taxi, incidentals, goods, services, allowances, breakfast / lunch / dinner / drinks); spend limits and budgets can be set per type.
- Fields per module (expenses, reports, trips, advances, projects), up to 135 custom fields, each with enable / mandatory / **show in PDF**. Expense fields include tax, reference, billable, customer, project, payment mode, **expense location**, paid through, **attendees**, tax inclusive, personal. Trip fields include business purpose, budget, meal and seat preference, visa required, international, flight / hotel / car / bus / train / ferry reservations.
- **Page layouts per expense category or travel type** (which fields show and are mandatory).
- Approvals: reports and trips use **hierarchical** (submits to / approves / forwards to on each user) or **custom criteria**; advances use **no approval**, simple (admins only) or custom.
- **Report types** (classify reports by purpose; used to pick approvals and workflows).
- **Validation rules** on reports and advances (block an action when data fails a rule; skipped for automated reports).
- Links and buttons (custom code actions).

## Expense policy (default policy, per policy)
- Policy settings: policy admins; uncategorised expenses allowed or treated as a violation; **trip submission window** (N days before travel, domestic and international, warning if late); upload the company travel policy to show on everyone's dashboard; **surcharge % on foreign-currency expenses**.
- **Category limits**: general limits for all categories (amount limit, receipt-required-above amount, description required) and an override per category; choose which categories employees may use.
- **Mileage**: km or miles; default category; **company vehicles** with their own rates; **dated mileage rates** (rate applied by expense date; one undated default).
- **Per diem**: daily allowance by travel location and duration; import rates; **components** (e.g. breakfast 30 %, lunch 40 %, dinner 30 %) and **supplements** (e.g. accommodation 120 % or a fixed amount); **part-day rates by travel hours**; per diem vs actuals.
- Rules: custom spend limits.
- **Audit**: every expense line checked for source mismatches, duplicates and fraud.

## Other pages
- Email templates: trip request, report, employee advance, **advance refund**, user onboarding.
- AI control centre: Ask Zia (assistant that completes tasks), English voice input, writing assistant, **forecasting**, **anomaly detection** (unusual spikes or drops) and insights in analytics; on/off per feature.
- Actions: email alerts, in-app notifications, field updates, webhooks, functions; daily usage limits (functions 10 000, webhooks 10 000, email alerts 500).
- Reporting tags; signals (alerts from connected apps); schedules.
- Integrations: **online reimbursement through ICICI, HSBC, SBI, Axis Bank**; accounting (Zoho Books, QuickBooks, Xero, Sage, Dynamics, Oracle, SAP); HR and projects (Zoho People, Zoho Projects); ride-hailing (Uber, Bolt Business); Microsoft 365, Google Workspace, ScanSnap scanner, CO2 calculator; VAT reclaim.

## Not opened
Organisation profile, users and customers lists (personal data), backups, subscription, workflow logs, widgets, incoming webhooks, connections, API usage, GST settings (did not load), each integration's detail page.

## YukthiX code check

Read-only check of the code on 14 Dec 2026 (no build, no tests). Paths are under `apps/api/src/` unless they start with `apps/` or `packages/`. "Decided" points to `docs/yukthix/reference/competitor-notes/compare-expenses-pay.md` (A rows) or answer numbers in `compare-summary.md`.

| # | Zoho feature | YukthiX | Evidence | Decided? |
|---|---|---|---|---|
| 1 | Roles: approver, submitter, custom | Yes | expense permission keys `org-structure/settings-registry.ts:53`; approver vs owner access `expenses/claims.service.ts:106-121` | - |
| 2 | GST rates, IGST, tax maths | Yes | `expenses/checks.ts:184-189`, setting `expense.gst.capture` `settings-registry.ts:307` (off by default) | A13 |
| 3 | Tax exemptions | Partial | blocked input credit reasons `expenses/dto.ts:30`, `expenses/starters.ts:3` | A13 |
| 4 | Currencies, live exchange rates | Partial | company rate table only, feeds off `expenses/fx.ts:7-17`; typed-rate check `settings-registry.ts:306` | - |
| 5 | Many policies | Yes | `ExpensePolicy` applies-if and priority `apps/api/prisma/schema.prisma:10478`; `expenses/checks.ts:27` | - |
| 6 | Approval routes (hierarchy, custom) | Yes | rules editor types `workflow/approval-policies.ts:48-50`; default steps `expenses/claims.service.ts:1044-1053` | answers 2644, 2785 |
| 7 | Reporting tags | Partial | project and re-bill only `schema.prisma` ExpenseLine `projectId`/`rebill`; `expenses/claims.service.ts:327` | - |
| 8 | Claim PDF template | No | receipts only `expenses/claims.service.ts:35,306` | - |
| 9 | SMS / WhatsApp notifications | No | WhatsApp only for candidates `candidate-whatsapp/` | - |
| 10 | Approval due date and reminder | Yes | `remindAfterHours`, `timeoutHours`, escalate `expenses/claims.service.ts:1044`, `workflow/approval-policies.ts:301` | - |
| 11 | Report automation (auto-create claims) | Partial | saved-items pool `expenses/claims.service.ts:508`; card lines `expenses/cards.service.ts:24-28`; no scheduled auto-claim | A1 |
| 12 | Categories with ledger codes | Yes | `ExpenseCategory.ledgerCode` `schema.prisma:10439`; `expenses/journal.ts` | - |
| 13 | Expense types and budgets per type | Partial | category kind `expenses/starters.ts:9`; no budgets | - |
| 14 | Merchants | Partial | merchant field, look-alike check `expenses/checks.ts:172`; no merchant list | - |
| 15 | Projects, billable | Yes | `expenses/claims.service.ts:296-297,327` | answer 1419 |
| 16 | Paid-through accounts | Partial | `payMode` personal / company card / company paid `expenses/claims-dto.ts:221` | - |
| 17 | Petty cash accounts | Partial | standing imprest advance settled by claims `expenses/claims.service.ts:167-172`; no office cash box with top-ups | - |
| 18 | Auto-scan receipts | Yes | `EXPENSE_OCR_ADAPTER` `expenses/ocr.ts:9,132` (off by default) | A3 |
| 19 | Automatic currency conversion | Yes | line `fxRate`/`fxSource` `schema.prisma` ExpenseLine; `expenses/fx.ts:17` | - |
| 20 | Expense expiry period | Partial | old bill only sends to finance check `expenses/claims.service.ts:892`, `settings-registry.ts:293` | - |
| 21 | Reminder for unreported expenses | No | daily job has advances and cards only `expenses/expenses-jobs.ts:40-41` | - |
| 22 | Corporate cards, personal spend recovery | Yes | `expenses/cards.service.ts:24-28`, `settings-registry.ts:310-313` (statement import, no live feed) | A11 |
| 23 | Custom fields, page layouts per category | No | form fixed by category kind `expenses/starters.ts:9` | - |
| 24 | Auto claim number and name | Partial | free title `schema.prisma` ExpenseClaim `title`; no number series found | - |
| 25 | Custom statuses | No | fixed `status` values `schema.prisma` ExpenseClaim | - |
| 26 | Last day of month for submission | Partial | payroll cut-off for approved claims `settings-registry.ts:298` | answer 2770 |
| 27 | Attach documents after submission | No | locked once sent `expenses/claims.service.ts:135` | - |
| 28 | Reason when approver edits | Yes | `expenses/claims.service.ts:1084-1090` | - |
| 29 | Reject one expense in a claim | Yes | approver lowers a line (to 0) with reason `expenses/claims.service.ts:1084-1089` | - |
| 30 | Block approving own claim / trip | Yes | `selfApproval: 'never'` `expenses/claims.service.ts:1044`, `expenses/trips.service.ts:365` | - |
| 31 | No recall once any approver has approved | No | withdraw allowed any time while submitted `expenses/claims.service.ts:1062`, `workflow/approvals-engine.service.ts:740-743` | - |
| 32 | Comment threads | Partial | decision and send-back reasons `expenses/claims-dto.ts:285-293` | - |
| 33 | Report types | No | - | - |
| 34 | Validation rules | Partial | built-in checks `expenses/checks.ts`; no admin-made rules | - |
| 35 | Trip: only expenses within trip dates | No | claim must link an approved trip `expenses/claims.service.ts:171`; line dates not checked (legs only `expenses/trips.service.ts:232`) | - |
| 36 | Trip: advance on approval | Yes | `expenses/trips.service.ts:234,254` | A5, A6 |
| 37 | Block claims on cancelled trips | Yes | approved trips only `expenses/claims.service.ts:171`; cancel `expenses/trips.service.ts:398-406` | - |
| 38 | Travel profile required | No | - | - |
| 39 | Trip allowance auto-created from per diem | No | per diem entered by hand `expenses/claims.service.ts:658-663` | - |
| 40 | Other travellers link to a trip | No | one `employeeId` per trip `schema.prisma:10709` | - |
| 41 | Trip fields and bookings | Partial | legs, stay nights, bookings incl. visa `schema.prisma:10737-10753`, `expenses/trips-dto.ts:84`; no meal/seat preference | A8 |
| 42 | Advances: approvals, rules | Yes | `settings-registry.ts:299-303`; `workflow/approval-policies.ts:50` | A6, answers 2861, 2862 |
| 43 | Advance refund | Yes | `expenses/trips.service.ts:636-663` | - |
| 44 | Choose allowed categories | Yes | no rule means not allowed `expenses/checks.ts:44-45` | - |
| 45 | Trip submission window (N days before travel) | No | - | - |
| 46 | Company travel policy on everyone's home | Partial | general `policies/` module with acknowledgement; not linked to expenses | - |
| 47 | Surcharge % on foreign-currency spend | No | only typed-rate tolerance `settings-registry.ts:306` | - |
| 48 | Category limits, receipt-above, justification | Yes | `ExpensePolicyRule` `schema.prisma:10496`; `expenses/checks.ts:86-89`; no "description required" | - |
| 49 | Mileage: vehicles, dated rates | Yes | `MileageRate` `schema.prisma:10513`; `expenses/claims.service.ts:650-656`; monthly km cap; starters car / two-wheeler `expenses/starters.ts:68-69` | A12 |
| 50 | Per diem: location, part day, meals | Partial | tier/country rate, half day, meals deduction `expenses/checks.ts:106-110`; no supplements, no rate import, no per diem vs actuals | A12 |
| 51 | Audit: duplicates, fraud | Yes | `expenses/checks.ts:179,211`; `ExpenseFlag`; `expense.finance_audit` `settings-registry.ts:292` | A13 |
| 52 | AI: assistant, anomaly, forecast | Partial | `help/assistant/`, `copilot/`; no expense anomaly or forecast | - |
| 53 | Actions: webhooks, functions | No | none in `expenses/` | - |
| 54 | Online reimbursement through banks | Partial | bank file with second-person release `expenses/payments.service.ts:291-315`; payroll route `settings-registry.ts:296-298`; no bank API | A10 |
| 55 | Accounting connectors | Partial | journal export `expenses/journal.ts`, `ExpenseJournal` | - |
| 56 | Ride-hailing (Uber, Bolt) | Partial | booking partner seam `TRAVEL_BOOKING_ADAPTER` `expenses/expenses.module.ts:27` | - |
| 57 | VAT reclaim, CO2 calculator, ScanSnap | No | - | - |
| 58 | Reports and analytics | Yes | CSV / Excel `expenses/reports.controller.ts:24`; GST input-credit register `expenses/reports.service.ts:145` | A14 |
| 59 | Reimbursement through payroll, taxable part | Yes | `expenses/payments.service.ts:158`; taxable part `expenses/claims.service.ts:1148` | A10, answer 2770 |

Screens: live pages under `apps/web/app/yx/(app)/expenses/` (claims, team, trips, advances, cards, card lines, to pay, reports) and `apps/web/app/yx/(app)/settings/expenses/page.tsx`.

Count: 59 rows. Yes 23, Partial 20, No 16.

### Worth adding (new, not already decided)
1. **No withdraw after the first approval** (row 31): setting "Employee can withdraw a claim after an approver has approved", default Allowed (today's behaviour), option Blocked.
2. **Trip date check on claim lines** (row 35): setting off by default; when on, a line on a trip claim dated outside the trip dates (plus N grace days) is flagged for the approver.
3. **Per diem added from the trip** (row 39): setting off by default; when on, the trip's legs and city tiers create the per diem line on the trip claim, employee can edit down only. Per diem above the exempt limit stays a taxable perquisite as today.
4. **Hard claim deadline** (row 20): add "Refuse" to the old-bill setting; default stays "finance check". Helps close GST input credit inside the return window.
5. **Reminder for saved, unclaimed spends** (row 21): weekly nudge from the saved-items pool, off by default.
6. **Trip notice window** (row 45): N days before travel, domestic and international separately; late trips are flagged, not blocked; off by default.
7. **Office petty cash box** (row 17): named custodian, top-ups, spends with bills, monthly reconcile; off by default. Common in Indian offices; GST bills captured the same way for input credit.
8. **Attendees on meals and entertainment** (rows 48, field list): optional field per category, off by default; supports the blocked-credit and perquisite check on food spend.
9. **"Description required" per category rule** (row 48): off by default.
10. **Claim PDF** (row 8): one PDF of a claim with its bills and GST split for the audit file; no setting (does not change behaviour).
11. **Forex card mark-up %** (row 47): add a set % (bank mark-up plus GST on it) to foreign-currency card or personal-card spend; off by default.
12. **Per diem supplements and per diem vs actuals** (row 50): let a policy allow either a flat per diem or actual bills for a category on a trip, not both; default per diem only as today.
13. **WhatsApp approval nudges** (row 9): reuse the WhatsApp channel for approve / reject / paid messages; off by default, opt-in per employee.

### Skip
- VAT reclaim, miles, CO2 calculator, ScanSnap: not Indian needs.
- Accounting connectors (Xero, Sage, QuickBooks, Dynamics, Oracle, SAP): the journal export covers it for now; add Tally only if customers ask.
- Direct bank APIs (ICICI, HSBC, SBI, Axis): the bank file with a second-person release and payroll route already pay people; APIs add security risk and per-bank work.
- Ride-hailing connectors (Uber, Bolt): Bolt is not in India; the booking partner seam is enough until a customer asks.
- Live exchange-rate feeds: kept off until reuse terms are confirmed (`expenses/fx.ts:7`).
- Custom fields (135), page layouts, custom statuses, report types, links and buttons, functions, custom modules: a configuration platform, not an HR need; adds testing cost.
- Scheduled auto-created claims: the saved-items pool and card statement already cover it.
- Chat threads on claims: send-back and decision reasons are enough.
- Travel profile with passport and preferences: personal data we do not need to hold; visa bookings already attach files.
- Other travellers linking to one trip: rare; each traveller raises their own trip.
- Attach documents after submission: send back for changes covers it, keeping a sent claim unchanged.
- Approve own trips option: we always block self-approval; keep it that way.
- Expense anomaly and forecast AI: wait until there is real customer data.
- Custom domain and branding for the expense app: one app, branded already at company level.

# Working screens (15 Dec 2026, founder OK'd create-and-delete; a Rs.1 test expense and test report were made and deleted, never submitted or approved)
- **Admin view**: dashboard (spend by month, totals for expenses, advances, reimbursements, trips; pending trips, reports for approval and reimbursement, unreported advances). Trips, reports and advances approval lists; record an offline advance; **batch payments** (reimburse many reports at once); corporate cards (bulk connect, auto-import statements, auto-match to expenses); **budgets** per category, cost centre, department or user, alert at a threshold, **block when the limit is reached**; analytics with 31 ready reports (expense details, unsubmitted expenses, by category / user / department / project / merchant / customer / attendee / currency, mileage, policy violations, report approval time, reimbursement details, awaiting reimbursement, liability summary, advances by user, trip reports, tax summary, card reconciliation, budget vs actuals, activity log, active users), favourites, shared and scheduled reports.
- **Employee view**: add expense (attach up to 5 receipts of 10 MB, autoscan), **bulk add expenses**, from cards; fields: report, date, merchant, category, amount, **itemize** (split one bill into categories), claim reimbursement tick, GST tax type (domestic, import, not applicable), goods or service, **place of supply**, description, project, invoice number. A **future date warns** but does not block. A category tied to a balance-sheet account is refused ("paid through and expense account cannot be the same"). Expense menu: split, clone, delete.
- **Report**: name, business purpose, duration, project, trip; **warning-level violations** shown on the report (e.g. expense date outside the report's dates); totals with non-reimbursable and advance applied. Submit asks the submitter to **pick an approver** (plus Cc); when an admin picks themself the button becomes **Approve** (self-approval). Not submitted: it would have approved a real report in a company linked to Zoho Books. Report delete is permanent; its expenses go back to unreported.
- **My settings**: submits to, policies, own bank account, **delegate** (create, submit and approve for me), **out-of-office approver**.

## Code check (15 Dec 2026)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Future-date warning | Yes | expenses/claims.service.ts |
| Batch reimbursement | Yes | claims.service.ts batch, payments.service.ts |
| Cards import and match | Yes | cards.service.ts, card-statement.ts |
| Approval delegation / out of office | Yes | workflow/approvals-engine.service.ts |
| Ready-made expense reports | Yes | expenses/reports.service.ts |
| Self-approval | Skipped earlier (3303) |
| **Spend budgets by category / department / person, warn or block** | **No** | budget only on trips (travel.ts, trips.service.ts) |
| **Itemize one bill across categories** | **No** | split only for card statement lines |
| **Bulk add several spends in one grid** | **No** | no match |
