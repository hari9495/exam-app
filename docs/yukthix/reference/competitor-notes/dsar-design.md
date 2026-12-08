# Data requests (DSAR): design note

Builder 1, 8 Dec 2026. A design note only: nothing here is built. Founder approval relayed by the lead (8 Dec 2026):
a design note for the data request tracker (PLT-27 `DsarScreen` in `packages/yx-ui/src/screens/platform-a/governance.tsx`),
the last item of build order 3040 before data regions and billing. It covers requests from people about their own
personal data under the Digital Personal Data Protection Act 2023 (DPDP Act) and the DPDP Rules 2025: access,
correction and completion, erasure, consent withdrawal, nomination and grievances, from employees, former employees and
candidates. The legal dates and periods below are the suggested defaults; each is marked for the company's lawyer, and
every one is a company setting (never hard-coded).

## 1. What exists today, and what to reuse

Checked in the code on 8 Dec 2026 (file and function named for each).

| Exists | Where | How the tracker uses it |
| --- | --- | --- |
| Me › Privacy "Download my data" (PPL-33) | `GET /people/me/data` (`ProfileService.myData`, `people.controller.ts`); web `app/yx/(app)/me/privacy/page.tsx` | The **access response for an employee is this file** (JSON or PDF, own record only, `Cache-Control: no-store`, audited `employee.data.exported`). The tracker records that it was produced and downloaded; it does not build a second exporter. Extended per module (section 4). |
| "Who accessed my data" | `ProfileService.accessLog` (audit rows `SENSITIVE_VIEW_ACTIONS` and `document.viewed`, 200 newest); setting `privacy.who_accessed` | Part of every access response (it is already inside `myData.viewedBy`). |
| Nominee for my data rights (DPDP s.14) | `privacy_nominees`; `PUT /people/me/privacy-nominee` with `@RequireStepUp`, `ownSession` | A nominee request is checked against the active nominee row (name, relation, email or phone) before anything else (section 3.4). |
| Retention periods shown to employees | settings `privacy.retention.internal_years` (8), `personal_years` (3), `special_years` (1), `payroll.document_retention_years` | The erasure checklist says per class "kept until <date>, by law/policy" from these same settings. |
| Special data erasure job | `ErasureService` (`people/erasure.service.ts`), sweep `privacy-erasure`, setting `privacy.erasure.enabled`, dry run | An erasure request for Special data **reuses its per-person path** (`due(tx, c, today, only)` already takes one person). It keeps consent records and pay records, and skips anyone still working or rejoining: the same rules apply. |
| Candidate data rights (HIR-05) | `POST /talent/data-requests/lookup` (`candidate:data_rights`), consent withdrawal, `candidate-retention` sweep (anonymisation), `legal_hold_at` | Candidate requests are logged in the tracker and **carried out by these existing actions**; the tracker links to them. |
| Service Desk privacy requests (SD-1.30) | `sd_privacy_requests`, `service-desk/privacy.service.ts` (access download, erasure as "[Removed]", desk legal hold) | Becomes one module of the checklist; its "DECISION NEEDED" (an employee's desk erasure keeps their name) is answered by question 3172. |
| Legal holds | `audit_legal_holds` (payroll audit, `audit.service.ts`), `candidates.legal_hold_at`, `sd_privacy_settings.legal_hold`, performance disputes `legalHold`, custom records (`records.repository.ts` checks `audit_legal_holds`) | Any hold touching the person blocks erasure, listed on the request with the hold's case reference; the handler refuses with that reason (section 3.5). |
| Recycle bin | `recycle-bin/*`, sweep `recycle-bin-retention` | Erased data never passes through the bin (an erasure that could be undone is not one); deleted items already in the bin are purged for that person as part of erasure. |
| Company scheduled export | `account/scheduled-export.service.ts` (AES-256 zip to the company's storage) | Not used for responses: it is the whole company's data to the company's storage. Named only so nobody reuses it for one person. |
| Company deletion and statutory records kept | `platform/company-deletion.service.ts` (`purge_company` keeps statutory records, answer 1975; sweep `retention-expiry`) | The same list of "statutory records" decides what an erasure keeps (section 3.6), so one list serves both. |
| Alumni sign-in (LIFE-4.04) | `lifecycle/alumni.service.ts`: one-time code to the personal email, read-only, `alumni.access_years` (7) | A **former employee's channel**: they ask and download here (section 3.1, 4). |
| Pre-boarding portal | `lifecycle/portal.service.ts` (one-time code, closed after joining but still readable; shows the grievance officer line) | An offer that never joined asks here. |
| Expiring share links | `documents/shares.service.ts` (hashed token, 1/7/30 days, audited opens) | **Not** used for responses (they are for one issued document to an outsider). A response is downloaded only after sign-in (section 4). |
| Audit | `audit()` in `org-structure.service.ts`; audit log | Every step is an audit row (section 6). |

## 2. The request model

### Tables (all tenant tables: `organization_id`, forced RLS with `tenant_isolation` and `support_session_excluded`, an `(organization_id, id)` key, on the `rls-isolation` list)

- `data_requests`: id, `ref` (DSR-YY-NNNN per company), `kind` (`access`, `correction`, `erasure`,
  `consent_withdrawal`, `nomination`, `grievance`), `principal_kind` (`employee`, `former_employee`, `candidate`,
  `offer`), `person_id` or `candidate_id` (one of them, checked), `by_nominee_id` (a nominee asking), `channel`
  (`me_privacy`, `alumni`, `preboarding`, `candidate_portal`, `logged_by_officer`), `received_at`, `identity`
  (`signed_in`, `code_to_registered_contact`, `documents_checked`; who checked, when), `due_on` (from the company
  setting, section 3.3), `extended_to` and `extension_reason`, `status` (`verifying_identity`, `collecting`,
  `response_ready`, `closed`), `outcome` (`done`, `partly_done`, `refused`), `refusal_reason` (chosen from a fixed list,
  plus a note), `assignee_user_id`, `legal_entity_id` (the person's entity, for scope), `created_at`, `closed_at`.
  The request text itself is **sealed** with the company key (`OrgSecretsCryptoService`): it is Personal or Special data
  about the asker.
- `data_request_items`: one row per module touched (people, time, leave, pay, expenses, learning, performance, engage,
  desk, documents, letters, candidates, custom objects): `action` (`include`, `correct`, `erase`, `keep`), `state`
  (`todo`, `done`, `blocked`), `kept_reason` (`law:<statutory list key>`, `hold:<hold id>`, `policy:<setting key>`),
  `done_by`, `done_at`. This is the kit's "Data pull by module" checklist and "Erasure log".
- `data_request_files`: the response pack (a stored file, `area = 'data-request'`, encrypted at rest like other
  stored files), `sha256`, `expires_at` (30 days), `downloaded_at` list. Files follow `stored-files.ts` and the
  company deletion rules.
- No new table for history: the request's timeline is read from the audit log (as the record history is today).

## 3. The tracker: from asking to closing

### 3.1 Intake (only from channels where the person is already known)

- **Employee**: Me › Privacy gains "Make a data request" (kind, a note). Signed in, so identity is `signed_in`;
  refused while acting for someone (`actingForOther`, as `myData`).
- **Former employee**: the alumni sign-in (one-time code to their personal email) gains the same form.
- **Offer that never joined**: the pre-boarding portal (closed portals stay readable; this one form is allowed there).
- **Candidate**: today a candidate has a portal link (`candidates.portal_token`); the request form lives there, else the
  privacy officer logs it after the HIR-05 lookup.
- **Logged by the privacy officer** (a letter, an email to the grievance officer, a call): the officer logs it and the
  request starts at `verifying_identity`. The officer sends a one-time code to the contact **already on the record**
  (never to an address given in the request); the person confirms by signing in to their channel. A request never
  proceeds on an unverified email.
- There is **no public anonymous form** in version 1 (question 3166): every channel above already knows the person, so
  identity checks stay simple and nobody can file requests about someone else.

### 3.2 Identity

Recorded on the request: how (`signed_in`, `code_to_registered_contact`, `documents_checked`), who checked, when. A
nominee (3.4) and anyone asking for a deceased or incapacitated person need `documents_checked` by two people.

### 3.3 Due dates and extensions (company settings; the lawyer confirms the defaults)

- `privacy.dsar.due_days`: days to answer access, correction, erasure, consent withdrawal and nomination requests.
  Suggested default 30 (the desk already tells admins "decide within 30 days" in `PrivacyService.tellAdmins`); values
  7 / 15 / 30.
- `privacy.dsar.grievance_days`: days to answer a grievance. Suggested default 30; the DPDP Rules 2025 set an outer
  limit for grievances (ninety days as we read them: **lawyer to confirm**), so the setting cannot exceed it.
- The clock starts when identity is verified (recorded), never before; the SLA chip shows the kit's `slaText`.
- **Extension**: once, with a reason from a fixed list (large volume, records in storage abroad, waiting for a legal
  hold decision) and a message to the person; never past the legal outer limit. Overdue requests show on Home for the
  privacy officer and the System Admin (one notification a day, not per request).
- Commencement: the rights duties of the DPDP Act apply from the date the Rules bring them into force (phased after
  November 2025). The tracker works before that date; the setting `privacy.dsar.enabled` is off until the company
  switches it on (question 3164).

### 3.4 Kinds of request

- **Access**: the response pack (section 4) per module; the summary of processing (purposes, categories, who it was
  shared with: payroll provider, background check vendor, statutory bodies) comes from a company text the officer keeps
  in Settings (question 3170).
- **Correction and completion**: routed to the existing change paths, never a direct edit from the tracker: identity and
  bank go through change requests (`employee_profile_requests`, maker-checker as today); other fields through the
  owning module. The request closes when those are decided; a refusal carries the reason.
- **Erasure**: per module, `erase` or `keep` with the reason (section 3.6). Special data uses `ErasureService` for that
  person; candidates use the existing anonymisation; desk uses `PrivacyService` erasure. **Nobody still employed** is
  erased beyond what the law allows while they work (their contract needs the record): the request is answered with
  what was erased and what is kept and why.
- **Consent withdrawal**: lists the person's consents (candidate consents, field consent `me/field/consent/withdraw`,
  night-shift and roster consents, background check consent) and withdraws them through their own endpoints; what
  stops (the feature) is said in the reply.
- **Nomination**: a nominee asks on behalf of a person who died or cannot act. The nominee must match the active
  `privacy_nominees` row, show proof (death certificate or medical certificate), and **two people** check it. The
  nominee gets access or erasure as the person could, through a one-time code to the nominee's recorded contact.
- **Grievance**: a complaint about how data was handled. Logged, answered within `grievance_days`; the answer tells the
  person they may complain to the Data Protection Board of India (the line the pre-boarding portal already shows).

### 3.5 Refusals and reasons (a fixed list plus a note; shown to the person)

Identity not verified in 30 days; a legal hold (case reference shown to the officer, a neutral reason to the person);
kept by law (the statutory list key); the data is someone else's (notes others wrote about them, question 3171); the
same request answered in the last 30 days; not a principal of this company.

### 3.6 What must be kept by law vs. what can be erased

One list, shared with company deletion (answer 1975), each entry with its period setting: payroll and tax records and
filings (`payroll.document_retention_years`, 8); PF / ESI / labour registers and returns; Form 16 and TDS; statutory
leave and attendance registers (`privacy.retention.internal_years`); POSH and grievance case records; consent records
(they prove lawful processing; `ErasureService` keeps them today); the audit log; anything under a legal hold. Erasable
once the purpose has ended: personal details (`personal_years`), Special data (`special_years`), photos, optional
profile fields, survey answers linked to the person, learning history, desk words and files, candidate data after
retention. Each `keep` item shows "kept until <date>" from the settings, so the person sees when it goes.

## 4. How responses are delivered

- **Only through the existing signed-in download**, never in an email body and never as an attachment: the employee
  downloads from Me › Privacy, a former employee from the alumni sign-in, an offer from the pre-boarding portal, a
  candidate from their portal link after a one-time code. The email says only "Your data request DSR-26-0031 has an
  answer. Sign in to read it." (no data, no link that works without sign-in).
- The pack is built **at the time of the answer** with the person's own view (masked identifiers as `myData` shows
  them), stored as a `data_request_files` row, kept 30 days, every download audited. Formats: JSON and PDF, as today.
- An employee's access pack **is** `myData` plus the modules not in it yet (attendance and leave, pay summaries,
  expenses, learning, performance results released to them, desk tickets, custom object records about them); each
  module adds a reader that returns only what that person may see of themselves (the self rules the modules already
  have), so no new access path is opened. A module that cannot answer automatically becomes a manual checklist item.
- Corrections and erasures are answered with the erasure log (what was erased, what is kept, why, until when).

## 5. Who sees and handles requests

- New keys: `privacy.request.handle` (see and work requests in scope) and `privacy.request.approve` (the second person
  for erasure, nominee and refusal steps). Both company or legal entity scope (a group company's officer per entity).
  Not given to any built-in role by default except the System Admin's role template; the company names its grievance
  officer by granting them.
- **Two-person checks**: carrying out an erasure, accepting a nominee or a deceased person's request, and refusing a
  request. The second person cannot be the handler (as payroll and company deletion do today).
- Never while acting for someone, and never in a support session (`support_session_excluded` on every table; the
  console sees counts only).
- Managers and HR see nothing of a request unless they hold the key: a data request is not part of the person's record
  or history.
- YukthiX staff never read requests or packs.

## 6. Audit

Every step is an audit row with the request id and no personal data in the metadata: `privacy.request.logged`,
`.identity_verified`, `.extended`, `.item_done`, `.erased` (counts only), `.response_ready`, `.downloaded`,
`.refused`, `.closed`. The request's timeline (kit "Activity") reads these rows. Audit rows themselves are kept by law
and never erased by a request.

## 7. Screens (build only from the kit)

- **Settings › Privacy programme › Data requests** (`DsarScreen` PLT-27 list and record, already in the kit with
  list, erasure record, overdue, empty and loading stories): the list with SLA chips and filters, the record with
  "Data pull by module", the erasure log and the activity. "Run erasure" opens a confirm dialog that names what goes and
  what is kept (house rule: the confirm is never disabled; pressed early it says what is missing).
- **Me › Privacy**: "Make a data request" and "My requests" (status, due date, download when ready). New pieces go into
  the kit first (a request form card and a request list card on the existing privacy screen), then live.
- Alumni, pre-boarding and candidate portal: the same two cards in the portal kit.
- A Settings menu entry for the new settings (`privacy.dsar.enabled`, `due_days`, `grievance_days`, the processing
  summary text) under Access and privacy.
- Pages fit 1278 x 635 with no page scroll; dates as "3 Nov 2026"; toasts when done.

## 8. Data regions

Data regions and region moves (PLT-45, PLT-46, question 3039) stay parked. The tracker stores nothing outside the
company's region: packs are stored files in the company's storage, as today.

## 9. Size in parts

| Part | Size | What |
| --- | --- | --- |
| 1 | M | Tables, keys, settings and menu entry; intake from Me › Privacy and by the officer; identity, due dates, extensions; the list and record screens live; access answered with today's `myData`; audit; rls-isolation. |
| 2 | M | Module readers for the access pack (time, leave, pay summaries, expenses, learning, performance, desk, custom objects); the response pack file and download; alumni and pre-boarding channels. |
| 3 | M | Erasure and correction: the statutory keep list shared with company deletion, per-module erase actions (reusing `ErasureService`, desk and candidate erasure), legal-hold blocking, two-person checks, the erasure log. |
| 4 | S | Candidates (portal form, linking HIR-05 actions), nominee and deceased-person requests, grievances, overdue notices on Home. |

Overall: L.

## 10. Tests (each part, positive and negative)

- Company B sees none of A's requests, items or packs (rls-isolation); a support session sees nothing.
- A person asks and downloads only their own; acting for someone is refused; a pack link without sign-in does nothing;
  emails carry no data.
- A logged request never proceeds before identity is verified; a code goes only to the contact on record.
- Erasure: kept-by-law items stay with their reason; a legal hold refuses; the second person cannot be the handler;
  re-running finds nothing more; Special data via `ErasureService` gives the same counts as its dry run.
- Due dates from the settings (fixed dates in tests, never today's); extension once only; overdue notices once a day.
- Nominee: a non-matching nominee is refused; matching but one checker is refused.

## 11. Questions for the founder (3164-3173)

Each suggested answer was checked against the code named.

- **3164**: build the tracker off by default (`privacy.dsar.enabled`), switched on by the System Admin, while
  Me › Privacy "Download my data" keeps working as today? Suggested: yes. Checked: `myData` needs no setting today and
  is used by `app/yx/(app)/me/privacy/page.tsx`; nothing changes for it.
- **3165**: due days 30 for rights requests and 30 for grievances, company settings, the grievance setting capped at
  the Rules' outer limit (lawyer to confirm the limit and the commencement date)? Suggested: yes. Checked: the desk
  already promises 30 days (`PrivacyService.tellAdmins`); there is no DSAR setting yet in `settings-registry.ts`.
- **3166**: no public anonymous request form in version 1; requests come from signed-in channels or are logged by the
  officer and verified by a code to the contact on record? Suggested: yes. Checked: employees (staff login), former
  employees (`alumni.service.ts` code sign-in), offers (`portal.service.ts`) and candidates (`portal_token`) all have a
  known channel.
- **3167**: responses only through the signed-in download, never in an email body or as an attachment, kept 30 days?
  Suggested: yes. Checked: `myData` streams with `no-store`; `shares.service.ts` links are for issued documents only and
  are not reused.
- **3168**: two-person checks for erasure, nominee or deceased-person requests and refusals, with new keys
  `privacy.request.handle` and `privacy.request.approve`? Suggested: yes. Checked: no `privacy.request.*` key exists
  (`rbac/assignable-permissions.ts`); company deletion and payroll already use a second person.
- **3169**: erasure keeps one shared statutory list with company deletion (answer 1975) and the existing retention
  settings, and never erases an employee's record while they work here? Suggested: yes. Checked: `ErasureService`
  already skips people still working or rejoining and keeps consent and pay records; `company-deletion.service.ts`
  keeps statutory records.
- **3170**: the access pack's "how we use your data" summary is a company text the officer keeps in Settings (not
  generated)? Suggested: yes. Checked: no such text exists today; the pre-boarding portal shows a fixed grievance line
  only.
- **3171**: notes others wrote about the person (performance private notes) stay out of the access pack until the
  lawyer decides (answer check 3109)? Suggested: yes. Checked: `myData` includes only notes the person wrote
  (`perfPersonNote` by `authorUserId`).
- **3172**: an employee's desk erasure goes through the HR erasure flow of the tracker (closing the desk's "DECISION
  NEEDED": their name stays while HR keeps the record)? Suggested: yes. Checked: the comment in
  `service-desk/privacy.service.ts` and its admin-only `desk.desk.create` check.
- **3173**: candidate requests use the existing HIR-05 actions (lookup, consent withdrawal, anonymisation, legal hold)
  and are only logged and answered in the tracker? Suggested: yes. Checked: `talent.controller.ts` routes under
  `candidate:data_rights` and `candidate-profile.service.ts` `lookup` / `setHold`.
