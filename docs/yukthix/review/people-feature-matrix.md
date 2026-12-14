# People / Core HR feature matrix: YukthiX vs Keka, greytHR, Zoho People, Darwinbox (14 Dec 2026)

Inputs: `functional-review-04-people.md` (this folder) and, in `../reference/competitor-notes/`: `people-research-2026-12.md` (law and summary table), `people-deep-keka.md`, `people-deep-greythr.md`, `people-deep-zoho.md`, `people-deep-darwinbox.md`.

**How this was built**
- **YukthiX column:** each row checked in the code, read-only, on branch `test/yukthix-main` at commit c810973ea (14 Dec). Paths are relative to the repo root `C:\D-drive\exam-app-org`:
  - `API` = `apps/api/src`
  - `REG` = `apps/api/src/org-structure/settings-registry.ts` (line numbers)
  - `SCH` = `apps/api/prisma/schema.prisma`
  - `WEB` = `apps/web/app/yx/(app)`
- **Competitor columns:** taken only from the research notes above. Those notes use public help centres and product pages, with no sign-ups or logins. Each cell carries a source tag. The tags are listed under the table.
- **Values:** Yes / Partial / No / ?.
  - "?" means the public material says nothing either way. It is not a "No".
  - **(pp)** marks a Darwinbox product-page claim. Darwinbox has no public help centre, so read these as claims. They count as Yes in the totals.

**One correction to the brief.** The brief listed "no Special class for custom fields" as a known gap. The code now has it: `CF_DATA_CLASSES` includes `special`, and Special values are sealed with the organisation's key (API/custom-fields/dto/create-custom-field.dto.ts:8, API/custom-fields/custom-field-values.ts:25). It came in commit e2c771abe on 7 Dec. Row 3 is therefore Yes.

## Matrix

| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|---|
| **Record and custom fields** | | | | | | |
| 1 | Employee record with personal, family, emergency and identity sections | Yes: API/people/people.controller.ts:227-241 (personal, family, emergency contacts); WEB/people/profile | Yes [K1] | Yes [G1] | Yes [Z2] | Yes (pp) [D1] |
| 2 | Custom fields on the employee record | Partial: types are only text, number, date and select (API/custom-fields/dto/create-custom-field.dto.ts:10); routes at API/people/people.controller.ts:248-282 | Yes [K2] | ?: none documented on the profile; the Field Library is documented for Expense only [G2] | Yes: 20+ types, lookup, formula, rules [Z2] | Yes (pp) [D12] |
| 3 | Sensitive ("Special") class on custom fields, encrypted | Yes: API/custom-fields/dto/create-custom-field.dto.ts:8; sealed values in API/custom-fields/custom-field-values.ts:25,115 | ? [K2] | ? [G2] | Yes: encryption, Personal/ePHI flag [Z2] | ? [D13] |
| 4 | Field-level access per role (hidden, masked, view, edit) | Yes: levels and reach in API/field-access/field-access-rules.ts:8-10; opening a cap needs a second person (rules :4, API/field-access/field-access.controller.ts:83-100) | Partial: "Hidden for everyone" is org-wide only [K1][K21] | Partial: read/write per item by role [G1] | Yes: per-field permissions by role [Z27] | ? [D13] |
| 5 | National IDs masked, reveal logged | Yes: SCH `EmployeeIdentifiers` (aadhaar_enc, aadhaar_last4, pan_enc); reveal route API/people/people.controller.ts:178 | ? [K1] | Yes: re-masks after 15 s [G1] | Yes: always masked [Z3] | ? [D13] |
| 6 | Self-service profile edits with approval | Yes: API/people/people.controller.ts:290-317 (profile requests); proof required, REG:620 | Yes [K31] | Partial: through Request Hub [G20] | Partial: photo approval only [Z2] | Yes (pp) [D1] |
| 7 | Effective-dated job history with an as-of view; corrections kept apart from real changes | Yes: API/employee-history/employee-history.controller.ts:47-53 (as-of, history); change type `correction` in API/employee-history/history-rules.ts:7,92 | Yes: change history; "Correction of data" vs "Change" [K16][K3] | Partial: position history reaches payslips only after payroll [G12] | Yes: career history [Z1] | Yes (pp) [D1] |
| 8 | Joining-date correction | **No**: `Employment.joinedOn` is set at hire; no change type rewrites it (API/employee-history/history-rules.ts:7). Only the continuous-service date can be edited (employee-history.controller.ts:64, employee-history/service-dates.ts) | Yes: "Correction of Date" [K3] | Yes: Joining Details card editable [G1] | ? [Z1] | ? [D13] |
| 9 | Employee code series | Partial: one prefix per legal entity (API/employee-history/employee-history.service.ts:1753; API/org-structure/dto.ts:90); uniqueness REG:233 | Yes: several series [K28] | Yes: several series by category [G6] | Yes: rule-based IDs [Z24] | ? [D13] |
| 10 | Find duplicate people and merge them | Yes: API/people/person-panels.controller.ts:115-152 (same person, merge, unmerge); WEB/people/same-person | **No**: duplicates cannot be merged [K21] | Partial: duplicate email/mobile warning [G6] | ? [Z2] | ? [D13] |
| 11 | Digital ID card | **No**: no ID-card feature in the code | Yes [K28] | Partial: access-card details only [G1] | ? [Z21] | ? [D13] |
| **Org and positions** | | | | | | |
| 12 | Legal entities, locations and masters | Yes: API/org-structure/org-structure.controller.ts:126-304 | Yes [K4] | Yes: categories, multi-company [G3] | Yes: entity > BU > division [Z4] | Yes (pp) [D1] |
| 13 | Department tree (parent and child) | Yes: SCH `Department.parentId`, `path` | Yes: sub-departments [K4] | **No**: flat lists [G3] | Yes: department tree [Z4] | Yes (pp) [D1] |
| 14 | Org chart | Yes: API/people/people.service.ts:173; WEB/people/org-chart | Yes: PDF/PNG/CSV download [K5] | Yes: drag to reassign, export [G4] | Yes [Z4] | Yes (pp) [D1] |
| 15 | Dotted-line or second manager | Yes: `dottedLineManagerIds` in API/employee-history/history-rules.ts:38 | Yes [K5] | **No**: one line manager [G4] | Yes: dual reporting [Z5] | Yes (pp): concurrent roles [D1] |
| 16 | Directory with search and filters | Yes: API/people/people.service.ts:119 (name, entity, department, location); WEB/people/directory | Yes [K7] | Yes: admin picks visible fields [G5] | Yes [Z4] | Yes (pp) [D1] |
| 17 | Positions (seats) with headcount | Yes: hire, promotion and transfer need a seat with room (API/positions/seat-rules.ts:8); off by default, REG:237 | ? [K6] | ? [G3] | ? [Z4] | Yes (pp): job, position or hybrid [D1] |
| 18 | Headcount plan | Partial: hiring-side plan only, REG:337 `ats.headcount_plan`; seat headcount in SCH `PositionVersion` | Yes [K6] | Yes: Manpower Planning (2026) [G23] | ? [Z19] | ? [D13] |
| 19 | Re-org draft with dry run before approval | Partial: plan, preview and drafts at API/people/restructure.controller.ts:162-206, checked person by person (restructure.service.ts:15-19). No cost-impact total found | ? [K4] | ? [G3] | Partial: sandbox for settings only [Z17] | Yes (pp): sandbox with cost impact [D1] |
| 20 | Transfer to another legal entity with continuity rules | Yes: REG:613-616 (leave, service, code, salary); merge, close and demerge in API/people/restructure.service.ts:15-17 | Partial: done as a joining-date change [K3] | ? [G12] | Partial: entity is an HR Process field [Z1] | ? [D13] |
| **Onboarding and pre-boarding** | | | | | | |
| 21 | Candidate portal before the employee record exists | Yes: API/lifecycle/portal.controller.ts:26-133 (code sign-in; personal, identity, bank, nominee and tax sections; documents) | Yes [K8] | **No**: the record must exist first [G6] | Yes: up to 120 days [Z7] | Yes (pp) [D2] |
| 22 | Offer flows into onboarding | Yes: API/lifecycle/lifecycle.controller.ts:221-227 (`ready-to-onboard/:offerId`) | Yes [K8] | Partial: through greytHR Recruit [G9] | Yes [Z9] | Yes (pp) [D2] |
| 23 | Checklists by rule, dependencies, date moves with the joining day | Yes: SCH `JourneyTemplate` (entity, location, department, employment type); API/lifecycle/journey-rules.ts:1-6; postpone at lifecycle.controller.ts:107 | Yes: applies-to rules, dependent tasks [K9] | Partial: event checklists [G27] | Yes: flows by applicability [Z8] | Yes (pp) [D3] |
| 24 | Batch (campus) joining with letters of intent | Yes: API/lifecycle/special-cases.controller.ts:62-87. Manual test PPL-14 still Fail on design details | Partial: bulk add from pre-boarding [K8] | ? [G6] | ? [Z7] | Yes (pp): bulk onboarding [D2] |
| 25 | Buddy assignment | Yes: API/lifecycle/people-registers.controller.ts:58-70; special-cases.controller.ts:56 | ? [K9] | ? [G27] | ? [Z8] | Yes (pp) [D2] |
| 26 | Statutory joining forms (PF Form 11, Form 2, ESIC) | Partial: tick tasks, not generated forms (API/lifecycle/starters.ts:70-72) | ? [K9] | Partial: prefilled PDF forms [G19] | Partial: regional HR forms [Z10] | Yes (pp): auto-generated [D2] |
| 27 | Document collection with a verification queue | Yes: API/documents/documents.controller.ts:113-134 (upload by type, requests, queue, decision) | Yes [K10] | Yes: accept or reject each section [G7] | Yes [Z7] | Yes (pp) [D2] |
| **BGV, e-sign and DigiLocker** | | | | | | |
| 28 | Background-check tracking with gates and consent | Yes: API/lifecycle/lifecycle.controller.ts:186-214; must-be-clear gates in API/lifecycle/bgv-gate.ts:4-25; consent with notice version in API/lifecycle/portal.service.ts:351-359 | Yes [K12] | Partial: profile keeps status only [G8] | ? [Z8] | Yes [D4] |
| 29 | Background-check vendor link | Partial: adapter seam with a dev fake only (API/documents/addon-adapters.ts:1-10, `BgvPartner` :59) | Yes: SpringVerify, InstaVeritas, Checkr, custom vendor [K12] | Yes: SpringVerify, InstaVeritas [G8] | ? [Z8] | Yes: SpringVerify [D4] |
| 30 | Sign a letter in the app (one-time code) | Yes: API/documents/letters/letters.controller.ts:227-234; pre-boarding API/lifecycle/portal.controller.ts:126-133 | Yes: own signature placeholders [K13] | Partial: acceptance click [G10] | Partial: accept/decline; signing needs Zoho Sign [Z7] | Yes (pp) [D1] |
| 31 | Third-party e-sign provider (DocuSign, Zoho Sign, emSigner) | **No**: none wired | Yes: DocuSign [K13] | Partial: Zoho Sign for Recruit offers only [G9] | Yes: Zoho Sign, DocuSign, Adobe Sign [Z11] | Yes: eMudhra emSigner [D5] |
| 32 | Aadhaar eSign | Partial: interface plus `DevFakeEsignProvider`, refused in production (API/documents/addon-adapters.ts:8-40) | ? [K13] | ? [G9] | ? [Z11] | ? [D5] |
| 33 | Company DSC signs letters (USB token, chain checked) | Yes: API/documents/signing.ts:3-9 (`usb-helper`; signed-pdf.ts checks the CCA chain and the bytes) | ? [K13] | Partial: PFX certificate, demo accounts only [G9] | ? [Z11] | ? [D5] |
| 34 | DigiLocker pull, or Aadhaar offline (XML/QR) check without storing the number | **No**: no code for either | ? [K10] | ? [G1] | ? [Z10] | ? [D2] |
| 35 | OCR of uploaded IDs | **No**: no OCR in API/documents, API/lifecycle or API/people | Yes: paid add-on [K11] | ?: OCR found for expenses only [G18] | Yes: Zia OCR auto-fill [Z18] | Yes (pp) [D2] |
| **Documents and letters** | | | | | | |
| 36 | Letter templates from Word, placeholders checked | Yes: API/documents/letters/letters.service.ts:178-189 (unknown placeholders, "did you mean"); templates at letters.controller.ts:39-105 | Yes: Word, clause library [K14] | Yes: .odt upload [G10] | Yes: mail merge [Z12] | Yes: DOCX variables [D6] |
| 37 | Letter approval and signatories | Yes: API/documents/letters/letters.controller.ts:112-132; approval in letters.service.ts:613-621 | Yes [K13] | Yes: up to 2 signatories [G10] | Partial: offer approvals (Oct 2026) [Z9] | Yes (pp): maker-checker [D1] |
| 38 | Bulk letter issue | Yes: API/documents/letters/letters.controller.ts:66-73; typed count confirmation (letters.service.ts:312-315) | Yes [K14] | Yes: bulk by filter [G10] | Yes [Z12] | Yes: Bulk Offer Generation app [D6] |
| 39 | Employee requests certificates and letters | Yes: API/documents/letters/letters.controller.ts:206-211; starter types in API/documents/letters/fields.ts:472-521 (salary, bonafide, employment, NOC, address proof) | Yes: self-service generation [K14] | Yes: request workflow [G10] | Partial: custom forms [Z12] | Yes (pp) [D8] |
| 40 | Appointment letter for every employee, with a catch-up list | Yes: locked joining task (API/lifecycle/starters.ts:3,59); people without one (API/documents/letters/letters.service.ts:302-310) | ? [K14] | Partial: joining-letter use case [G10] | Partial: appointment letter (Apr 2026) [Z9] | ? [D6] |
| 41 | Letters issued by events (confirmation, relieving, experience, no-dues) | Yes: API/lifecycle/last-day.service.ts:113-117; confirmation starter API/documents/letters/fields.ts:333 | Yes: probation outcome letters [K15] | ?: no exit trigger found [G10] | Partial: exit documents generated [Z14] | Partial: confirmation-extension letter [D6] |
| 42 | Service certificate within 10 days of exit, never held | **No**: the experience letter can be held until clearance (API/lifecycle/last-day.service.ts:114,139-145; API/documents/letters/letters.service.ts:43); no due date | ? [K17] | ? [G14] | ? [Z14] | ? [D13] |
| 43 | Document types with expiry and re-verification | Yes: API/documents/reverification.controller.ts:19-52; REG:210; work permits REG:610 | Yes: expiring docs, request to renew [K10] | Partial: card-expiry event workflow [G28] | Partial: org-file expiry only [Z10] | ? [D13] |
| 44 | Policy library with acknowledgement | Yes: REG:154-164 (due days, reminders, typed name, re-acknowledge on new version) | Yes: can block the portal [K10] | Yes: enforce before ESS [G19] | Yes: acknowledgement and consent [Z10] | Yes (pp) [D1] |
| **Probation and confirmation** | | | | | | |
| 45 | Probation policy by scope, with an extension cap | Yes: REG:250-259 (months by entity, type and grade; max total months; review reminder) | Yes [K15] | Yes: lookup by category [G11] | **No**: no native module [Z13] | Partial: confirmation API only [D7] |
| 46 | Probation review, confirmation, auto-confirm, BGV gate | Yes: review at API/lifecycle/exits.controller.ts:110; extend at API/people/people.controller.ts:330; auto-confirm REG:259 (off by default); gate API/lifecycle/bgv-gate.ts:16-25 | Yes: milestones, several forms [K15] | Yes: workflow from N days before [G11] | Partial: date-based workflows [Z13] | Partial: extension letter [D6] |
| **Transfers, promotions and bulk changes** | | | | | | |
| 47 | Promotion and transfer with approval, effective date and a past-date limit | Yes: API/employee-history/employee-history.controller.ts:129-172; rules API/employee-history/history-rules.ts:76-79; past-date limit REG:247 | Partial: effective dates; no transfer workflow article [K16] | **No**: direct edits [G12] | Yes: HR Process [Z1] | Yes (pp) [D3] |
| 48 | Scheduled (future-dated) changes page | Yes: WEB/people/scheduled/page.tsx (waiting or future changes; moving a date sends it back for approval) | Partial: dashboard is a "later milestone" [K16] | ? [G12] | Partial: applied on the effective date, no dashboard found [Z1] | ? [D13] |
| 49 | Bulk changes (increment, reassign) with dry run and one approval | Yes: API/people/bulk-changes.service.ts:20-23; routes API/people/people.controller.ts:339-400 | Yes: bulk import, Global Admin only [K30] | Partial: mass manager transfer in the org chart [G4] | Yes: bulk HR Process [Z1] | ? [D13] |
| 50 | Life-event journeys (transfer, first report, maternity return) | Yes: API/lifecycle/life-events.service.ts:10-11 | ? [K9] | Partial: event workflows [G20] | Partial: HR Process checklists (Sep 2026) [Z1] | Yes (pp): promotion, maternity templates [D3] |
| **Lifecycle edge cases** | | | | | | |
| 51 | Pause, sabbatical or long-absence status | **No**: statuses are only probation, confirmed and notice (API/employee-history/history-rules.ts:12) | **No**: documented as not possible [K21] | ? [G1] | Yes: custom statuses such as "Long Absence" [Z6] | ? [D13] |
| 52 | Fixed-term contracts: end date, reminders, end action, maximum length | Yes: SCH `Employment.contractEndOn`, `contractReminded`; REG:407-410; API/lifecycle/contract-limit.ts | Yes: extend, convert, end [K32] | Partial: contract-expiry event [G20] | ? [Z6] | ? [D13] |
| 53 | Fixed-term pay parity warning (IR Code s.2(o)) | **No**: no code found | ? [K32] | ? [G20] | ? [Z1] | ? [D13] |
| 54 | Retrenchment flow: notice, 15 days per year, re-skilling fund, permission gate at 300+ | Yes: API/lifecycle/exits.service.ts:460-467, 612-627; permission requests API/lifecycle/exit-extras.service.ts:552-603 | ? [K17] | ? [G13] | ? [Z14] | ? [D13] |
| 55 | Absconding, death in service, retirement, VRS; no termination during maternity | Yes: API/lifecycle/special-cases.controller.ts:96-211; REG:400-405; `MATERNITY_BLOCKED` API/lifecycle/exit-rules.ts:13 | ? [K17] | Partial: involuntary exit types [G13] | Partial: Deceased flow [Z14] | ? [D13] |
| **Exit, clearance, F&F, rehire and alumni** | | | | | | |
| 56 | Resignation by the employee, with withdrawal | Yes: API/lifecycle/exits.controller.ts:42-52; WEB/me/resignation | Yes [K17] | Yes [G14] | Yes [Z14] | Yes [D11] |
| 57 | Notice by policy, early release, buy-out | Yes: REG:262-263; API/lifecycle/exits.service.ts:66-69 | Yes [K17] | Yes: shortfall recalculated [G14] | Yes [Z14] | Partial: notice end date shown [D11] |
| 58 | Clearance with owners, block and sign-off; unreturned assets recovered in F&F | Yes: API/lifecycle/exits.controller.ts:74-102, 202-221; REG:268 `asset.recovery_to_fnf` | Partial: exit tasks; asset recovery to F&F [K17] | Yes: Pre Clearance > Clearance > Post Clearance; assets as a task [G13] | Yes: clearances, reopen with reason; assets only as form content [Z14] | Yes (pp): parallel clearances [D3] |
| 59 | Exit interview form | Yes: API/lifecycle/exits.controller.ts:64-69,153-159; SCH `ExitInterview` | Partial: survey switched on per person [K18] | Partial: date and notes only [G14] | Yes: templates [Z14] | ? [D13] |
| 60 | Login cut and approvals moved at the last day | Yes: API/lifecycle/last-day.service.ts:71-101 (sessions, login, approvals, tasks, delegations) | Yes: time-zone cut-off, delegation [K29] | Partial: manual disable [G14] | Yes: 08:30 the day after [Z14] | ? [D13] |
| 61 | Hand-off to F&F | Yes: API/lifecycle/exits.controller.ts:187-193; API/lifecycle/settlement.ts; API/payroll/fnf.service.ts | Yes: 5-step settle [K19] | Yes [G14] | Partial: through Zoho Payroll [Z14] | Yes (pp) [D1] |
| 62 | Rehire with a policy (code, PF, service, leave, probation) and an eligibility flag | Yes: REG:391-398; API/lifecycle/rehire-policy.ts; API/lifecycle/special-cases.controller.ts:38-50; flag API/lifecycle/exits.service.ts:74 | Yes: Cancel & Rejoin [K20] | Yes: Rehire Check [G6] | Partial: no rejoin in People (community thread); Zoho Payroll rehires once [Z15] | ? [D13] |
| 63 | Alumni portal (letters and payslips after leaving) | Yes: API/lifecycle/alumni.controller.ts:19-57; 7 years by default, REG:388 | ? [K17] | Yes: add-on, 18 months [G15] | ? [Z26] | ? [D13] |
| **Self-service, directory and mobile** | | | | | | |
| 64 | Employee self-service hub (profile, documents, letters, requests) and own delegation | Yes: WEB/me (documents, letters, change-requests, requests, privacy, delegation); delegations end at exit (API/lifecycle/last-day.service.ts:93-100). Manual test PPL-30 still Fail against the design | Yes; delegation on exit only [K1][K29] | Yes; delegation set up by an admin [G1][G20] | Yes [Z21][Z22] | Yes (pp) [D8] |
| 65 | Mobile app | Partial: installable web app (apps/web/app/manifest.ts, apps/web/public/yx-sw.js); no store app | Yes [K24] | Yes: 11 languages [G17] | Yes [Z21] | Yes (pp) [D8] |
| **Workflows, approvals and audit** | | | | | | |
| 66 | Approval reminders, escalation, and a second person for sensitive changes | Yes: REG:167-168; second person on bulk changes (API/people/bulk-changes.service.ts:20-23), restructure (API/people/restructure.service.ts:16-18) and field-access opening (API/field-access/field-access-rules.ts:4) | Yes [K25] | Yes: escalation; employee-creation approval [G20][G25] | Yes: TAT rules [Z23] | Yes (pp): maker-checker [D1] |
| 67 | Audit log, long retention, history per record | Yes: 8 years by default, REG:769; API/people/people.controller.ts:186 (`employees/:id/activity`) | Partial: 4 modules; reports kept 3 months [K22] | Yes [G21] | Partial: kept 6 months [Z16] | Yes (pp) [D1] |
| **Privacy, DPDP and Aadhaar** | | | | | | |
| 68 | Aadhaar optional, sealed, last 4 shown | Yes: optional at API/lifecycle/portal-dto.ts:78-82; SCH `EmployeeIdentifiers.aadhaarEnc`, `aadhaarLast4` | ? [K1] | Yes: masked [G1] | Yes: masked [Z3] | ? [D13] |
| 69 | Uploaded Aadhaar image masked or redacted | **No**: no redaction code | ? [K10] | ? [G1] | ? [Z3] | ? [D13] |
| 70 | Data-rights requests (DSAR) with due days; employee privacy page (who accessed my data, my data as PDF) | Yes: API/people/data-requests.controller.ts:75-200; REG:446-450 (30 days by default); REG:433; API/people/people.controller.ts:125,139; API/people/my-data-pdf.ts | ? [K22] | ? [G1] | Partial: GDPR page; no DPDP [Z25] | ? [D13] |
| 71 | Retention schedule and erasure after exit | Partial: REG:436-441 (records 8 years, personal 3, Special 1); erasure off by default; API/people/erasure.service.ts | ? [K21] | ? [G1] | Partial: auto-delete in Japan only [Z17] | ? [D13] |
| 72 | Compliance thresholds watch (10 POSH, 20 grievance, 300 standing orders) and POSH register | Partial: the 300 check runs only inside a retrenchment (API/lifecycle/exits.service.ts:612-627); POSH cases with IC members (API/cases/cases.service.ts:31,210) but no IC term alerts or annual report | ? [K17] | Partial: POSH complaint as a Request Hub type [G20] | ?: no confidential cases found [Z29] | ? [D13] |
| **Import, export and integrations** | | | | | | |
| 73 | Bulk employee import with column matching | Partial: CSV or Excel, at most 500 rows and 2 MB (API/people/employee-import.ts:8-9); saved drafts | Yes [K30] | Yes: many importers [G16] | Yes [Z28] | Yes (pp) [D2] |
| 74 | Export with saved views | Yes: API/people/workforce.controller.ts:62-88 | Yes [K26] | Yes: .xlsx export [G5] | Yes: password-protected [Z28] | Yes (pp) [D10] |
| 75 | Public People API and webhooks | **No**: the public API covers candidates and exams only (API/public-api/public-candidates.controller.ts, public-exams.controller.ts); integration events are hiring events (API/integrations/integration-events.service.ts:46) | Yes [K27] | Partial: API is an add-on [G26] | Yes: REST and webhooks [Z20] | Yes [D7] |
| **Analytics** | | | | | | |
| 76 | Headcount and attrition reports, small groups hidden | Yes: API/people/attrition.ts:1-4; REG:179 `analytics.min_group` | Yes [K26] | Yes: Analytics Hub [G22] | Yes [Z19] | Yes (pp) [D10] |
| 77 | Attrition-risk prediction | **No**: API/people/attrition.ts computes rates only | ? [K26] | ?: no AI found in Core HR [G18] | Yes: Zia attrition risk [Z18] | Yes (pp) [D10] |
| **AI** | | | | | | |
| 78 | AI answers People questions (headcount, profile, reporting line) | Partial: Ask YukthiX tools cover help, leave, attendance, requests and policies only (API/copilot/copilot-tools.ts:69-151) | Partial: MCP read tools [K23] | Yes: NAVOS [G18] | Yes: Zia [Z18] | Yes (pp) [D9] |
| 79 | AI takes People actions after confirmation | Partial: actions exist for leave, attendance, requests and expenses (API/copilot/copilot-actions.ts:53), none for People | **No**: read-mostly, cannot approve [K23] | Yes: co-pilot with confirmation [G18] | Yes: admin bulk actions [Z18] | Yes (pp) [D9] |
| 80 | MCP or Claude connector | **No**: no MCP code in API | Yes: 23 tools [K23] | Yes (Dec 2026) [G18] | ? [Z18] | Yes: 280+ tools [D9] |

### Totals (80 rows)

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 55 | 13 | 12 | 0 |
| Keka | 46 | 9 | 3 | 22 |
| greytHR | 34 | 22 | 4 | 20 |
| Zoho People | 40 | 19 | 1 | 20 |
| Darwinbox | 45 (mostly pp) | 4 | 0 | 31 |

Read the totals with care:
- A competitor "?" means only that the public help says nothing. Darwinbox has no public help centre, so it has the most "?" cells.
- Many rows test India-law or YukthiX-specific features that competitors do not document, for example rows 40, 42, 53-55 and 68-72. That lifts YukthiX's Yes count.
- A fairer view is the 41 **buyer-basics rows** that every buyer compares: 1-2, 6-7, 9, 12-16, 21-23, 27, 29-31, 35-39, 43-45, 47, 49, 56-59, 61-62, 64-67, 73-75 and 78. On those rows:

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 32 | 6 | 3 | 0 |
| Keka | 36 | 5 | 0 | 0 |
| greytHR | 25 | 10 | 4 | 2 |
| Zoho People | 31 | 8 | 1 | 1 |
| Darwinbox | 34 (mostly pp) | 2 | 0 | 5 |

The three YukthiX "No" basics are the third-party e-sign provider (31), OCR (35) and the public People API (75).

**Source tags** (from the research notes; full URLs are in those notes)

**Keka** (article ids open at `https://help.keka.com/hc/en-us/articles/<id>`)
- K1 39946786383889 (profiles, field permissions, layout)
- K2 39946691316881, 39946622521873 (custom fields, bulk import)
- K3 43778056810641 (employment periods); 39946554102673 (joining-date correction)
- K4 39946699284625, 39946718212881 (org structure, sub-departments)
- K5 39946562767121 (org tree); 39946661531921 (managers, dotted line)
- K6 39946779468945 (headcount planning); 51982100608785 (job architecture)
- K7 39946693071249 (visibility)
- K8 39946846921105, 39946753229457 (pre-boarding, FAQ)
- K9 39946891829009 (task templates, profile-field tasks)
- K10 39946667147025 (documents, enforced acknowledgement, expiring docs)
- K11 Document Parser OCR add-on (people-deep-keka.md §8)
- K12 39946751400465 (InstaVeritas); SpringVerify, Checkr, custom vendors (deep §10)
- K13 39946796352017 (DocuSign, document workflow)
- K14 50733572328081 (clause library); self-service generation (release 2026-02-09)
- K15 44618297640081 (probation outcome letters); milestone evaluation (deep §11)
- K16 48025071269905 (future-dated changes)
- K17 39946630255761 (initiating exit; exit settings, deep §13)
- K18 39946500929297 (exit survey)
- K19 39946770277009 (F&F)
- K20 Cancel & Rejoin (deep §13)
- K21 39946862257937 (no merge); 39946817315345 (no temporary deactivation)
- K22 39946831073297 (audit logs)
- K23 52711896556433 (MCP connector)
- K24 Mobile App section (deep §17)
- K25 RBAC, business partners, approvals (deep §18-19)
- K26 analytics, report scheduling (deep §21)
- K27 integrations, API, webhooks (deep §18, §22)
- K28 39946699709329 (ID card); 39946565641745 (number series)
- K29 53420567541649 (exit delegation); portal cut-off by time zone (deep §13)
- K30 39946523126545 (bulk job import); 39946765523473 (bulk exit limits)
- K31 39946717777425 (profile changes approval)
- K32 39946752841361 (contract workers)

**greytHR** (paths under `https://www.greythr.com/help-admin/`)
- G1 core-hr/manage-employee-profiles-greythr/ (profile, DPDP masking)
- G2 employee-settings/employee-info-setup-guide/ (no profile custom fields)
- G3 employee-settings/add-edit-employee-categories/ (flat categories)
- G4 core-hr/organization-chart-manager-assignment/
- G5 employee-settings/configure-employee-details-directory/
- G6 core-hr/onboarding-new-employees-guide/ (add employee, number series, Rehire Check)
- G7 workflows/employee-onboarding-workflow/
- G8 greythr-integrations/background-verification-unite-apps/
- G9 recruit/send-offer-letters-digital-signature/ (Zoho Sign; PFX demo-only)
- G10 core-hr/generate-employee-letters/
- G11 employee-settings/configure-employee-probation-period/; confirmation workflow
- G12 core-hr/position-history-details
- G13 core-hr/manage-employee-offboarding-process/
- G14 core-hr/employee-separation-details/
- G15 core-hr/enable-alumni-portal-access/
- G16 core-hr/excel-import-bulk-data/
- G17 help-ess-mobile/explore-more-mobile-app
- G18 greythr-navos/navos-ai-assistant-greythr/; new-releases/connect-greythr-to-claude-chatgpt-mcp-connector/
- G19 core-hr/manage-employee-documents/; core-hr/create-release-company-policies/
- G20 workflows/setup-workflow-levels-modules/; workflows/delegate-workflow-employee/; request-hub/manage-approval-workflows/
- G21 Audit Log Report (people-deep-greythr.md §23)
- G22 Analytics Hub, Query Builder (deep §24)
- G23 Manpower Planning (deep §25)
- G25 workflows/employee-creation-workflow-guide/
- G26 pricing page, API add-on (deep §26, §29)
- G27 core-hr/create-tasks-checklists-guide/
- G28 core-hr/passport-visa-details-management

**Zoho People** (KB = `https://help.zoho.com/portal/en/kb/people/administrator-guide/`)
- Z1 settings/employee-information/articles/employee-hr-process
- Z2 common-settings/articles/creating-and-editing-forms-zoho-people
- Z3 common-settings/articles/data-masking-in-form-fields
- Z4 settings/manage-accounts/articles/organization-structure-zoho-people; Organization Tree
- Z5 settings/employee-information/articles/dual-reporting
- Z6 settings/employee-information/articles/employee-status
- Z7 onboarding-service/articles/candidate-onboarding-flow
- Z8 onboarding-service/articles/employee-onboarding-flow
- Z9 onboarding-service/articles/offer-and-appointment-management
- Z10 files-document-management/articles/document-acknowledgement; file-consent-opt-in-opt-out
- Z11 files-document-management/articles/e-signature-zoho-sign
- Z12 common-settings/articles/letter-template; mail-merge-template-zoho-people
- Z13 community topic "why-custom-fields-modules-for-standard-hr-processes" (no probation module)
- Z14 offboarding/articles/offboarding-in-zoho-people
- Z15 zoho.com/in/payroll/help/employer/employees/rehire-employees.html
- Z16 operations/data-administration/articles/activity-log-zoho-people
- Z17 operations/data-administration/articles/recycle-bin-zoho-people; sandbox
- Z18 zia-zoho-people/articles/zia-prompts
- Z19 reports/articles/employee-information-reports
- Z20 common-settings/articles/workflow-zoho-people (webhooks); marketplace integrations
- Z21 mobile app guide
- Z22 operations/employee-information/articles/delegations-management-zoho-people
- Z23 common-settings/articles/approvals-overview-use-cases
- Z24 settings/employee-information/articles/employee-id-generation
- Z25 compliance (GDPR only)
- Z26 alumni (section empty when fetched)
- Z27 settings/manage-accounts/articles/user-access-control-zoho-people
- Z28 zoho.com/people/help/adminguide/form-import-export.html
- Z29 query-management/articles/case-categories (HR Help Desk)

**Darwinbox**
- D1 darwinbox.com/products/core-hr (pp)
- D2 darwinbox.com/products/employee-onboarding (pp)
- D3 darwinbox.com/products/journeys (pp)
- D4 support.springworks.in, Darwinbox integration KB (partner doc)
- D5 emudhra.com/en/emsigner/technology-partnerships-darwinbox (partner)
- D6 askdarwin.darwinbox.com KB article titles (titles only)
- D7 getknit.dev API directory (third-party summary of the official API)
- D8 darwinbox.com/innovations/mobile-hrms (pp)
- D9 darwinbox.com/innovations/artificial-intelligence-in-hr/super-agent (pp); Claude connector press release (Nov 2026)
- D10 darwinbox.com/products/people-analytics (pp)
- D11 softwarefinder.com, how to resign in Darwinbox (third party)
- D12 darwinbox.com/innovations/extensibility (pp)
- D13 no public evidence (help centre needs a login)

## Gaps we must close

| Priority | Gap (rows) | Who has it | Why |
|---|---|---|---|
| High | Service certificate within 10 days of exit, never held (42) | Law, not a competitor feature | MSO 2026 (services): a service certificate within 10 days. Today the experience letter can be held until clearance. This is the one legal gap in People. |
| High | Third-party e-sign and a real Aadhaar eSign provider (31, 32) | Keka, Zoho, Darwinbox (greytHR partly) | Offer, appointment and policy signing is expected. Our Aadhaar eSign is a dev fake that is refused in production. |
| High | Background-check vendor link (29) | Keka, greytHR, Darwinbox | Tracking and gates are built, but no vendor can send results. SpringVerify is the common pick across all three. |
| High | Public People API and webhooks (75) | Keka, Zoho, Darwinbox (greytHR as an add-on) | Payroll, IT and access tools need joiner, mover and leaver events. Our API and events are hiring-only. |
| High | Pause / sabbatical / long-absence status (51) | Zoho | Long leave, suspension pending inquiry and sabbaticals need a status that keeps the person but pauses login, approvals and headcount. Keka also lacks it, so we can win here. |
| Medium | Joining-date correction (8) | Keka, greytHR | A wrong joining date is a common import error. Today it needs a new hire record. Payroll and gratuity depend on it. |
| Medium | Richer custom fields: more types (multi-select, file, lookup) and per-section placement (2) | Keka, Zoho | Buyers bring their own fields. Text, number, date and select cover most cases, but not files or multi-select. |
| Medium | Ask YukthiX for People: answers (headcount, reporting line, my letters) and confirmed actions (request a letter, update an address) (78, 79) | greytHR, Zoho, Darwinbox | The assistant is built and governed. It only lacks People tools. |
| Medium | Import larger than 500 rows (73) | All four | A 2,000-person company cannot move in one file. |
| Medium | Generated statutory joining forms (Form 11, Form 2, ESIC declaration) (26) | Darwinbox (greytHR and Zoho partly) | Today they are tick tasks. The data to fill them is already collected at pre-boarding. |
| Medium | Several employee-code series (permanent, trainee, contract) (9) | Keka, greytHR, Zoho | One prefix per legal entity does not fit companies that number trainees or contract staff apart. |
| Medium | Fixed-term pay parity warning (53) | Nobody | IR Code s.2(o) needs pay at least equal to a comparable permanent worker. It is cheap to warn at hire and at a revision. |
| Medium | Store mobile app or richer installable app (65) | All four | Field and shop-floor staff expect a store app. This is the same gap as in attendance. |
| Low | OCR on uploaded IDs (35) | Keka (add-on), Zoho, Darwinbox | Saves typing at pre-boarding. Keep it optional. |
| Low | MCP / Claude connector (80) | Keka, greytHR, Darwinbox | Buyers start to ask for it. It can reuse the Ask YukthiX permission model. |
| Low | Attrition-risk prediction (77) | Zoho, Darwinbox | Nice to have. Our attrition rates and small-group hiding come first. |
| Low | Digital ID card (11) | Keka | Cheap to add, and wanted for factories and security gates. |
| Low | Re-org cost impact in the dry run (19) | Darwinbox | The person-by-person dry run is there; a CTC total per plan would finish it. |

## Where YukthiX leads

None of these were found in the competitors' public material. Darwinbox's help centre could not be read.

- **India-law exits (54, 55).** The retrenchment flow works out 15 days' pay per year and the re-skilling fund. At 300+ workers it blocks approval until the government permission is recorded (API/lifecycle/exits.service.ts:612-627). There are also absconding notices on a timeline, death in service with payees and a family letter, retirement and VRS, and a block on termination during maternity. Competitors handle these as manual checklists.
- **Appointment letter for everyone (40).** It is a locked joining task (OSH Code s.6(1)(f)), with a catch-up list of current staff who have no letter.
- **Field-level access with two-person opening (4, 66).** Hidden, masked, view or edit per field and per reach. Loosening needs a second person; closing applies at once. Special and statutory fields have a floor. Keka can only hide a field org-wide.
- **Sealed Special data (3, 5, 68).** Aadhaar and Special custom fields are encrypted and shown as the last 4. Reveals are logged. Aadhaar is optional by design.
- **Duplicate person merge and unmerge (10).** Keka documents that it cannot merge.
- **DPDP tooling (70).** A data-request inbox with identity check, due days, extension, refusal and erasure; "who accessed my data"; a my-data PDF; a privacy nominee. Zoho has only a GDPR page, and nobody documents DPDP.
- **Company DSC signing with chain checks (33).** The company's own USB token signs letters, and the signed PDF is accepted only after the CCA chain and the bytes are checked. greytHR's PFX path is demo-only.
- **Positions with seat rules (17)** and **inter-entity transfers with continuity choices (20).** Restructure plans can merge, close or demerge entities, with leave, service, code and salary rules.
- **Rehire policy (62).** Code, PF, same-year tax, service, gratuity, leave, probation and earlier warnings are each a company choice. Competitors offer a rejoin button and a flag.
- **Alumni portal included (63).** 7 years by default, with letters and pay documents. On greytHR it is a paid add-on for 18 months.
- **BGV gates (28, 46).** A background check can be required to be clear before joining or before confirmation. The consent is recorded against a notice version.
- **Bulk changes and restructure done safely (49, 19).** Every row runs through the real change engine as a dry run. The batch is stored all or nothing and approved once by someone other than the requester.

The legal items in `functional-review-04-people.md` section A still apply. Nothing in this matrix changes them.

---
Not checked:
- I did not open the web screens. YukthiX "Yes" means the API and the page exist, not that the screen matches its design. Two People manual tests still fail on design (PPL-14, PPL-30).
- I did not verify SSO/SCIM, the report builder or recycle-bin restore for People, so they have no row.
