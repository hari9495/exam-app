# Platform tools plan (no build yet)

Builder 2, 2 Dec 2026. A plan only: nothing here is built. The founder's order puts the platform tools last (answer
2750: 103 custom forms, 104 workflows, 105 report builder, 106 field-level control and the platform A / B screens, after
tier 2 and the rest of tier 3; answer 2694: the ANL-05 report builder comes with the metric layer, P09).

Source: `packages/yx-ui/src/design-live-guard.known.json` on 2 Dec 2026 lists 56 designed platform screens that no live
page renders (17 in `platform-a`, 39 in `platform-b`), plus `ReportBuilderScreen` (ANL-05, counted under `proctoring`).
"Live in the API" below was checked by reading `apps/api/src` on the same day; anything marked *check* needs a
closer read before the batch starts.

Sizes: S = one builder batch with tests, M = two batches, L = three or more.

## The groups at a glance

| Group | Screens | Size | Depends on |
| --- | --- | --- | --- |
| 1. Request types and custom forms (103) | 2 (+ lookups, shared with 3) | L | rules engine forms (exists) |
| 2. Custom objects, layouts and packages (103) | 5 | L | group 1 |
| 3. Rules, validation, lookups, "why" (104) | 9 | M | rules engine (exists) |
| 4. Workflow studio, runs and AI build (104) | 8 | L | group 3 |
| 5. Report builder (105) | 1 (+ ANL pages) | L | the P09 metric layer (2694) |
| 6. Field-level control (106) | 0 designed of its own; 2 related | M | P02 data classes (exist) |
| 7. Integrations, developers, chat app, partners | 6 | M | connected apps, webhooks, public API (exist) |
| 8. Data governance: DSAR, data region, region move | 3 | M | exports (exist) |
| 9. Copilot actions and agents | 6 | L | Ask YukthiX assistant (exists) |
| 10. Help and growth inside the app | 7 | S | What's new, Talk to us, set-up hub (exist) |
| 11. Billing, trials, cancellation, referral, payouts | 8 | M | parked with plans and apps (founder) |
| 12. Access states | 2 | S | the app's 403 / 404 pages (live) |

---

## 1. Request types and custom forms (103): L

Screens: `RequestTypeBuilderScreen` (PLT-24), `RequestSheetPhone` (PLT-05 phone), `LookupTablesScreen` (PLT-34 list,
shared with group 3); also `settings: MobileCustomRequestScreen` (not a platform screen; parked, 2998: it waits for this
group).

Live in the API: the P18 forms engine on the P19 rule language (`rules-engine/forms.ts`): typed sections and fields,
"when ... then show / hide / require / lock / set / limit" rules, server-side checking of every answer and formula
fields; the Service Desk catalogue items and question library use it today. The approvals engine
(`workflow/approvals-engine.service.ts`) with approval policies (PLT-12, live). The "+ New" request picker (PLT-05) is
live for the built-in types.

Missing: a company-defined request type (a form plus its approval route plus its effect: a record, a task, a payroll
line for review); its storage and versions; the generic "my custom request" list and record; the phone sheet.

Risks: security (who may define a type, which effects a type may have: an effect that touches pay must go to review,
never straight to payroll; the built-in effects are an allow-list, never free code); RLS on every new table (types,
versions, submissions, answers); performance (form rules evaluated on every save; keep the interpreter, no eval);
data classes (a custom field marked Sensitive must follow P02 like a built-in one).

Build order:
1. (M) Request type: storage, versions, the PLT-24 builder (layout and policy tabs) on the existing forms engine, the
   approval route from approval policies; effect "record only". API e2e for RLS, keys, versions.
2. (S) Submitting: the "+ New" picker lists published custom types; the request sheet (desk and PLT-05 phone);
   My requests and Approvals show them (the shared inbox already does for built-in types).
3. (S) Effects beyond "record only": a task, a document request, a payroll line for review (never auto-applied).

## 2. Custom objects, layouts and packages (103): L

Screens: `ObjectBuilderScreen` (PLT-22), `LayoutBuilderScreen` (PLT-23), `CustomObjectScreen` and `CustomObjectPhone`
(PLT-26), `PackagesScreen` (PLT-25).

Live in the API: custom fields on built-in records (`custom-fields`, Settings › Custom fields is live) with values per
class; the forms engine (group 1).

Missing: company-defined objects (their fields, relationships and scope model), record lists and records, layouts per
role with conditional rules, and packages (versioned bundles of objects, types and rules, promoted from sandbox to live
with a diff and a second person).

Risks: the biggest RLS surface of the plan (every object's records are tenant rows, plus the object's own scope model:
who sees which record); a "scope" bug leaks data, so each object needs the same per-record checks as built-in records
(another company 404, wrong key 403) generated from one place, not per object; query performance on generic
key-value storage (decide JSONB with GIN indexes or typed columns before building); promotion is a change to live
data: maker-checker and an audit trail of what changed.

Build order (after group 1):
1. (M) Objects and fields (PLT-22) with the scope model; records list and record (PLT-26 desk) with RLS and per-record
   checks generated from the object definition. Decide storage first (a design note in this folder).
2. (S) Layouts (PLT-23): per role, conditional rules from the forms engine, locked fields; PLT-26 phone.
3. (M) Packages (PLT-25): export a bundle, diff, request promotion, a second person promotes; sandbox first.

## 3. Rules, validation, lookups and "why" (104): M

Screens: `AutomationsScreen` and `AutomationDetailScreen` (PLT-35), `ValidationRulesScreen` and `ValidationRuleDrawer`
(PLT-36), `LookupTablesScreen` (PLT-34), `ImpactPreviewDrawer` (PLT-33), `NoticeOfChangePanel` (PLT-44),
`WhyPanelDrawer` and `WhyPanelSheet` (PLT-37).

Live in the API: the P19 automation engine (`rules-engine/automation.service.ts`): modules register record types,
allow-listed fields, triggers (outbox events or time), versioned rules, run trace, loop protection, per-company limits,
dry runs and recipes; the Service Desk's rules page uses it (Desk set-up › Rules). Conditions are data, never code
(`conditions.ts`, `expressions.ts`). Letters, expenses payments, requisitions, exits and journeys already call it.

Missing: the company-wide Automations list and record (PLT-35) across modules; validation rules on HR records
(PLT-36: "block save when ..."), none exist today (*check*: no `validation_rule` anywhere in the API); lookup tables
(PLT-34) as data the rules read; the impact preview before a rule or setting change (PLT-33); the notice of change to
people a change affects (PLT-44); the "why" panel that explains a computed value or a refusal from the rule trace
(PLT-37).

Risks: a validation rule that blocks saves can lock HR out of a record (always allow an override with a reason, never
on statutory fields); performance (validation runs on every save: keep it the same interpreter, cap rules per record
type); security (the impact preview must count only what the viewer may see, no names outside their scope).

Build order:
1. (S) Automations list and record (PLT-35) over the existing engine, with the dry run and the run trace; each module's
   handlers as they are.
2. (S) Lookup tables (PLT-34) and validation rules (PLT-36) for People records first (a new record type in the engine),
   override with reason, audited.
3. (S) Why panel (PLT-37) from the run trace; impact preview (PLT-33) and notice of change (PLT-44) for settings
   changes first.

## 4. Workflow studio, runs and AI build (104): L

Screens: `WorkflowStudioScreen` (PLT-55), `TemplateGalleryScreen` (PLT-56), `WorkflowVersionsScreen` (PLT-58),
`RunLogScreen` (PLT-59), `RunDetailScreen` (PLT-60), `ScriptEditorScreen` (PLT-61), `AiBuildPanelScreen` (PLT-62),
`JobsErrorsScreen` (PLT-38).

Live in the API: the automation engine's run trace and dry runs (group 3); approvals engine; scheduled sweeps (jobs)
without a user-facing error list.

Missing: multi-step workflows (a canvas of steps beyond one rule: waits, branches, approvals, actions), their versions
and templates, the run log and run detail across workflows, a user-facing list of failed jobs with retry, and the
script step and AI build.

Risks: the script editor (PLT-61) runs company-written code: it needs a sandbox with no network, no file system, a time
and memory cap, and a narrow API; **recommend leaving it out of the first release** (question below). AI build
(PLT-62) must only propose a draft a person reviews, using the company's AI credits (2749), never publish. Long-running
workflows need durable state (BullMQ is already used) and idempotent steps; a run must never act on another company
(the worker sets the tenant context per step).

Build order (after group 3):
1. (M) Workflow definitions and versions (PLT-55, PLT-58) as data on the engine: steps = existing triggers, conditions,
   approvals and module actions; template gallery (PLT-56) with the existing recipes.
2. (S) Run log and detail (PLT-59, PLT-60) from the run trace; jobs and errors (PLT-38) with retry for the scheduled
   sweeps.
3. (S) AI build panel (PLT-62): a draft from a description, reviewed and published by a person.
4. Script step (PLT-61): only after a security review of the sandbox (see the question).

## 5. Report builder (105): L

Screens: `ReportBuilderScreen` (ANL-05, under `proctoring`); the report library (ANL pages) is live.

Live in the API: the report library and scheduled reports (`reports`, `scheduled-reports`, `analytics`), the export
log; each report is a fixed query with its own scope checks.

Missing (2694): the metric layer (P09): named measures and dimensions with their scope rules, so a person can group,
filter and chart without writing a query; then the builder on top.

Risks: performance (ad-hoc grouping over large tables: pre-aggregated or capped queries, timeouts, a row limit);
security (every measure applies the viewer's scope and data classes; a group smaller than the company's minimum is
hidden, as product analytics does for companies under 5); exports follow the existing export log.

Build order:
1. (M) The metric layer for People and Time (measures, dimensions, scope), behind the existing report library.
2. (M) The builder (ANL-05): pick measures and dimensions, group, filter, chart, save to the library, schedule.

## 6. Field-level control (106): M

Screens: no dedicated designed screen among the 56. Related: the object builder's field sensitivity (PLT-22) and the
access states (group 12).

Live in the API: P02 data classes per field on built-in records (Public, Internal, Confidential, Special), checked per
read; custom fields carry a class; `field-permissions` with redaction exists from the earlier product (used by the
`/v2` screens and the staff console: *check* whether any YukthiX route still uses it).

Missing: a Settings page where HR sees each field's class and who may see or edit it by role, and changes it within
limits (Special and statutory fields cannot be loosened), with an audit and a preview of who gains or loses access.

Risks: the highest security risk of the plan: one wrong change exposes salary or health data. Changes need a second
person, the preview, an audit, and a floor that cannot be lowered. Performance: the class lookup is already on every
read; keep it cached per company with invalidation on change.

Build order:
1. Design first (kit): the field access page (none is drawn yet).
2. (M) Read-only page of classes and access by role; then changes with a second person, the preview and the floor.

## 7. Integrations, developers, chat app and partners: M

Screens: `IntegrationsScreen` (PLT-14), `DevelopersScreen` (PLT-15), `ChatAppSettingsScreen` and `ChatAppView`
(PLT-29), `PartnersScreen` (PLT-30), `EorConnectorSetup` (PLT-49).

Live in the API: connected apps (`integrations/connected-apps`), integration events, outgoing webhooks with a URL
allow-list (`webhooks`), the public API with API keys and its own throttling (`public-api`), calendar sync providers,
WhatsApp and SMS channels; Settings › Integrations is live with its own page (not the designed PLT-14).

Missing: the designed PLT-14 integrations hub on the live data; a developers page (API keys, scopes, webhooks, logs:
*check* how keys are issued today); the Teams / Slack chat app (install, linked users, chat-safe request types); the
partners directory; the EOR connector (no API at all).

Risks: API keys and webhook secrets (shown once, hashed, rotated, scoped; never logged); chat apps act for a person
(each action re-checks the person's keys; nothing Confidential is posted into a chat); webhooks to internal addresses
(the allow-list exists).

Build order:
1. (S) PLT-14 on the live connected apps; PLT-15 developers on the existing keys and webhooks (rotate, scope, log).
2. (M) Chat app (PLT-29) for approvals first, with the WhatsApp approvals work (2742).
3. Partners and EOR connector when a partner is chosen (2749).

## 8. Data governance: DSAR, data region, region move: M

Screens: `DsarScreen` (PLT-27), `EntityDataRegionScreen` (PLT-45), `RegionMoveScreen` (PLT-46).

Live in the API: "Download my data" and "Who accessed my data" (Me › Privacy), the access log, the scheduled company
export, the recycle bin and retention jobs. No data subject request tracker; no data region per legal entity (*check*:
the database is one region today).

Missing: the DSAR tracker (requests from people and former people, due dates under the DPDP Act, what was sent);
data regions and moving a company's data between regions.

Risks: DSAR responses carry personal data (sent through the existing download, never by email body); region moves are
an infrastructure project (a second database region, a cut-over with no data loss) and should wait for a real
customer need.

Build order: (S) DSAR tracker on the existing exports; data region and region move: park until a customer needs a
second region (question below).

## 9. Copilot actions and agents: L

Screens: `CopilotActionWeb`, `CopilotActionPhone`, `CopilotActionChat` (PLT-47), `AgentPlanDesk`, `AgentPlanPhone`
(PLT-63 / PLT-64), `AgentActionsLogScreen` (PLT-48).

Live in the API: the Ask YukthiX assistant (`help/assistant`: answers from the person's own records and policies,
feature requests, a staff review page). It does not act.

Missing: actions proposed by the assistant and confirmed by the person (apply leave, raise a request), plans of
several steps, and the log of what agents did.

Risks: an assistant that acts must use the person's own session and keys for every step, show the exact change before
it happens, and never act on someone else; prompt injection from record text; cost on the company's AI credits.
The Anthropic API key for Ask YukthiX is still to be set (founder reminder).

Build order: (M) single confirmed actions (PLT-47 web, then phone and chat) on the existing request APIs; (M) plans of
several steps and the actions log (PLT-63, PLT-64, PLT-48).

## 10. Help and growth inside the app: S

Screens: `WhatsNewDrawer` and `WhatsNewSheet` (PLT-50), `TalkToUsDialog` (PLT-41), `QuickStartPanel` (PLT-39),
`FeatureRequestsScreen` (PLT-51), `SwitchOnScreen` (PLT-40), `PoliciesPageScreen` (PLT-31: the Time & Leave policies
summary page; *check* it against the live Policies pages, it may be a duplicate).

Live in the API: What's new (`help/whats-new`, the staff console writes it; the app shows it in the help drawer), the
company Policies pages (HLP-10),
Talk to us (`help/talk-to-us`, Home's nudge card), tours and the set-up hub, feature requests from the assistant, the
console's feature switches.

Missing: the designed drawers and sheets on that data (the app shows its own simpler versions: *check* each against the
design-live rule), the in-context "switch on" for a module that is off, and the feature request list for the person.

Risks: low. Switching a module on must stay with the company admin and audit.

Build order: one (S) batch: PLT-50 and PLT-41 on the live calls, PLT-31 checked against the Policies pages, PLT-39 on the set-up hub, PLT-51 on the assistant's
feature requests, PLT-40 on the module switches.

## 11. Billing, trials, cancellation, referral and payouts: M (parked)

Screens: `BillingScreen` (PLT-19), `TrialReadOnlyScreen` and `TrialReadOnlyPhone` (PLT-43), `TrialExtensionDialog`
(PLT-42), `CancellationFlow` and `CancellationConfirm` (PLT-52), `ReferralScreen` (PLT-53), `PayoutReadinessScreen`
(PLT-54), and the plans.

Live in the API: `billing` (plans, quotas, usage, Stripe checkout and webhook) from the earlier product.

Parked: plans and apps are parked to the end (founder, compare-summary "Plans and apps parked"); build with the plans
bundle decision. Risks when built: payments through the provider's pages only, webhooks verified, no card data stored.

## 12. Access states: S

Screens: `AccessStateScreen` and `AccessStatePhone` (PLT-18: access denied with Request access, not found, not
enabled).

Live: the app's 404 and 403 pages and the maintenance page (T2-G part 2) use other kit states; the "not enabled"
(module off) state has no page.

Build order: one (S) batch with group 10 (module switch on).

---

## Suggested order across groups

1. Group 10 and 12 (S each): quick, low risk, finish designed screens already backed by the API.
2. Group 3 (M): rules, lookups and validation over the existing engine: the base for 1, 2 and 4.
3. Group 1 (L): request types and custom forms (also unparks 2998's custom request).
4. Group 7 part 1 (S): integrations hub and developers on the live APIs.
5. Group 6 (M): field-level control, design first, with a security review.
6. Group 4 (L): workflow studio and runs (script step only after its own review).
7. Group 2 (L): custom objects, layouts, packages.
8. Group 5 (L): metric layer, then the report builder (2694).
9. Group 9 (L): copilot actions and agents (with the AI key in place).
10. Group 8 DSAR (S); data region and group 11 when their business need comes.

## Questions for the founder (numbers 3036 to 3040)

- 3036: The script step in the workflow studio (PLT-61) runs company-written code. Suggested answer: leave it out of
  the first release; offer the built-in actions and the AI build instead; revisit after a sandbox security review.
- 3037: Custom object storage: one generic table with JSON fields, or a table per object. Suggested answer: one generic
  table with JSONB and indexes per object, scope and RLS generated from the definition; decide in a design note before
  group 2.
- 3038: Field-level control has no drawn screen. Suggested answer: draw it in the kit first (Settings › Directory &
  privacy), with a second person for every loosening and a floor for Special and statutory fields.
- 3039: Data regions and region moves (PLT-45, PLT-46). Suggested answer: park until a customer needs a second region.
- 3040: Order. Suggested answer: as above (groups 10 and 12, then 3, 1, 7, 6, 4, 2, 5, 9, 8, 11).
