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
