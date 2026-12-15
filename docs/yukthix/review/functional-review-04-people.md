# Functional review 04: People / Core HR (14 Dec 2026)

Sources:
- **Code inventory:** read-only, 14 Dec, branch `test/yukthix-main` at c810973ea. Main files:
  - apps/api/src/people, employee-history, org-structure, positions, field-access, custom-fields
  - apps/api/src/lifecycle (joining, journeys, exits, probation, alumni, rehire policy, settlement)
  - apps/api/src/documents (letters, signing)
  - apps/web/app/yx/(app)/people and me
- **Matrix:** `people-feature-matrix.md` (this folder). It has 80 rows, each with code evidence and competitor sources.
- **Research:** docs/yukthix/reference/competitor-notes/people-research-2026-12.md and the four `people-deep-*.md` notes. Law figures marked "Medium" there come from law-firm summaries; open the gazette before building a timer on them.

## Verdict
People is the broadest part of YukthiX and ahead of all four competitors on Indian law and on privacy. It has:
- **Records:** effective-dated history with an as-of view, corrections kept apart, a scheduled-changes page.
- **Access and privacy:** field-level access (hidden, masked, view, edit) where loosening needs a second person, and sealed Special data. Aadhaar is optional and shown as the last 4. Duplicate people can be found, merged and unmerged.
- **Org:** department tree, dotted lines, positions with seat rules, and restructure plans checked person by person, including moves between legal entities.
- **Joining:** a candidate portal before the record exists, checklists by rule, batches, buddies, background-check gates with recorded consent, and a locked appointment-letter task with a catch-up list.
- **Exit:** India-specific exit flows (retrenchment with the 300+ permission gate, absconding, death in service, retirement, VRS), clearance, login cut at the last day, F&F hand-off, a rehire policy and an alumni portal.
- **DPDP:** a data-request inbox, "who accessed my data", and a my-data PDF.

What is missing:
- **One legal gap:** the experience letter (our service certificate) can be held until clearance. The Model Standing Orders want it within 10 days of exit.
- **Partner links:** e-sign, Aadhaar eSign and background-check vendors are dev fakes only. There is no People API or webhooks.
- **Lifecycle holes:** no pause or sabbatical status, and no joining-date correction.
- **Buyer basics we are thin on:** custom field types, imports over 500 rows, a store app, and Ask YukthiX for People questions.

**Correction to the brief.** "No Special class for custom fields" is out of date. Commit e2c771abe (7 Dec) added it: apps/api/src/custom-fields/dto/create-custom-field.dto.ts:8 and custom-field-values.ts:25.

## A. Must fix (law)
| # | Gap | Today | Law | Fix |
|---|---|---|---|---|
| A1 | Service certificate held | The experience letter is "holdable": while HR holds the exit's letters, it waits until clearance (api/src/lifecycle/last-day.service.ts:114, 139-145). It has no due date | Model Standing Orders 2026 (services, under IR Code s.29): a service certificate within **10 days** of discharge, termination, retirement or resignation, stating designation, nature of work and period (Medium: law-firm summaries) | Make the experience letter the service certificate. It is never held, is due on the last day + 10 days, and shows an overdue alert. A hold may still apply to the relieving letter, with a warning (see E1) |
| A2 | Fixed-term pay parity | Contracts have an end date, reminders, an end action and a maximum length (REG:407-410), and gratuity after 1 year is handled in F&F (api/src/payroll/fnf.service.ts:383-395). No check of pay against permanent staff | IR Code **s.2(o)**: a fixed-term worker's pay and benefits are not less than a permanent worker doing the same or similar work | Warn at hire and at every pay change when a fixed-term CTC is below the lowest permanent CTC for the same designation and grade (or below the grade's pay range) |
| A3 | Aadhaar images | The Aadhaar number is sealed, optional and shown as the last 4 (schema `EmployeeIdentifiers`; api/src/lifecycle/portal-dto.ts:78-82). An uploaded Aadhaar card image is stored as uploaded, with no mask or redaction | Aadhaar Act **s.29** and UIDAI guidance: a kept copy must be **masked** (last 4 only); Aadhaar is not mandatory for non-statutory uses (s.8, Puttaswamy) | The Aadhaar document type asks for the masked Aadhaar and says why. HR's checklist step "masked: yes/no" blocks verifying an unmasked copy. Offline XML/QR check later (C) |
| A4 | Erasure off by default | Retention years are set (records 8, personal 3, Special 1; REG:436-438), but "Delete Special data when its period ends" is **off** by default (REG:441) | DPDP Act **s.8(7)**: erase when the purpose is served unless a law requires keeping it. Rule 8(3): keep at least 1 year. Obligations apply from about **13 May 2027** | Turn the default on for new companies before May 2027, and ask existing companies in the set-up hub. Keep the legal-hold override |
| A5 | Minors and monitoring | The only age rule is a minimum of 14 (api/src/people/profile.service.ts:17). Field tracking and presence features do not check age | DPDP **s.9(3)**: no tracking or behavioural monitoring of a child (under 18, s.2(f)). How this sits with the s.7(i) employment basis is not settled (Medium) | Block field tracking and presence-based features for anyone under 18 by date of birth, with a clear message. Ask a guardian's consent for any data beyond employment |
| A6 | Thresholds pass silently | Headcount is checked against 300 only inside a retrenchment (api/src/lifecycle/exits.service.ts:612-627). POSH cases exist, but there are no IC term alerts and no annual report | POSH **s.4** (10+: Internal Committee at each office), **s.21** (annual report); IR Code **s.4** (20+: grievance committee), **s.28** (300+: standing orders) | A thresholds card per establishment on a rolling 12 months. It warns at 10, 20 and 300 and lists the duties each one starts. Add IC member terms with expiry alerts, and an annual-report draft from case counts |
| A7 | Notice of change | No 21-day notice task found when a company changes hours, leave or shift rules (no code for IR s.40) | IR Code **s.40**: **21 days'** notice before changing Third Schedule conditions | When a setting on the Third Schedule list changes (hours, leave, shifts, pay), offer a dated notice and a 21-day effective date by default |
| A8 | Breach notice to people | Platform-side reminders before the CERT-In and DPDP due times exist (api/src/jobs/scheduled-sweeps.queue.ts:76-77). No tenant-facing page to tell affected employees | DPDP **s.8(6)**, **Rule 7**: tell each affected person without delay; the Board within 72 hours (the tenant is the fiduciary). Applies from May 2027 | A breach notice template per company, with the list of affected people and a sent register, fed from the platform incident record |

## B. Should add (buyers expect it)
| # | Item | Why |
|---|---|---|
| B1 | **E-sign provider plus real Aadhaar eSign** (matrix 31, 32) | Keka, Zoho and Darwinbox have it. Ours is a dev fake refused in production (api/src/documents/addon-adapters.ts:8-40). The provider decision is in E3 |
| B2 | **Background-check vendor link** (29) | Gates and consent are built, but no vendor can send results. SpringVerify is connected by Keka, greytHR and Darwinbox |
| B3 | **People API and joiner/mover/leaver webhooks** (75) | The public API and integration events are hiring-only. IT, payroll and access tools need these events (E5) |
| B4 | **Pause / sabbatical / long-absence status** (51) | Statuses are only probation, confirmed and notice (api/src/employee-history/history-rules.ts:12). Zoho has custom statuses; Keka documents that it cannot do this (E2) |
| B5 | **Joining-date correction** (8) | Only the continuous-service date can be edited today. Keka and greytHR allow a correction (E4) |
| B6 | Custom field types: multi-select, file, lookup, long text; placement by section (2) | Keka and Zoho have them. Ours are text, number, date and select |
| B7 | Ask YukthiX People tools: headcount, reporting line, "my letters", and confirmed actions such as requesting a certificate (78, 79) | greytHR, Zoho and Darwinbox answer People questions. The governed action pattern already exists for leave and attendance |
| B8 | Imports over 500 rows (73) | All four import larger files. A 2,000-person migration needs four files today (api/src/people/employee-import.ts:8-9) |
| B9 | Generated PF Form 11, Form 2 and ESIC declaration (26) | Today they are tick tasks (api/src/lifecycle/starters.ts:70-72). The data is already collected at pre-boarding |
| B10 | Several employee-code series by employment type (9) | One prefix per legal entity today. Trainees and contract staff are often numbered apart |
| B11 | Store mobile app, or an installable app with offline document reading (65) | All four have store apps. This is the same gap as attendance B-list |

## C. Ideas, later
- **DigiLocker pull at pre-boarding** and **Aadhaar offline XML/QR check** that never stores the number. No competitor documents either. Both are legally clean (Aadhaar s.8A).
- **MCP / Claude connector** reusing Ask YukthiX permissions and audit. Keka, greytHR and Darwinbox have one.
- **OCR** of PAN and other IDs at pre-boarding, optional.
- **Fixed-term cockpit:** contracts ending in 30, 60 or 90 days, renew or end, with the parity check from A2.
- **Statutory-letter timers dashboard:** appointment letter at joining, service certificate at exit + 10 days.
- CTC total per restructure plan; attrition-risk signals; digital ID card.

## D. Known open items
- **Manual tests (People, page by page):** 49 tests. 26 Pass, 21 Not run, 2 Fail.
  - **PPL-14 Pre-boarding batches: Fail (28 Oct).** Steps P1-P4 work. The differences are design ones: no "Offers issued" column, the date format, and the change-date dialog (button greyed out, no email checkbox). A builder fix was recorded on 28 Oct; the retest is still due.
  - **PPL-30 My documents and letters: Fail (26 Oct).** Live is the old "My documents" (uploads only). The design is one list: uploads, letters, payslips, Form 16, certificates and policies, with expiry alerts and share links. The founder agreed to follow the design including the menu. The fix is listed as "Monday item 5"; the retest is still due.
- **Dev fakes that cannot go live:** Aadhaar eSign and the background-check partner (api/src/documents/addon-adapters.ts, "DECISION NEEDED"). Company DSC signing has a real pilot path (`usb-helper`, api/src/documents/signing.ts) next to the dev fake.
- **Off by default:** positions (REG:237) and Special-data erasure (REG:441, see A4).
- **New, manual test not yet run:** Special custom fields (commit e2c771abe, 7 Dec) have unit tests. Their manual test MT-3080-SPECIAL-COMPANY-FIELDS is written, but it has no status or runs yet.
- **Not checked in this review:** SSO/SCIM, the report builder and recycle-bin restore for People records.

## E. Decisions for the founder

**E1. Service certificate and the letter hold (law A1)**
- Option 1: the experience letter becomes the service certificate. It is never held and is due on the last day + 10 days. HR may still hold the relieving letter, with a warning.
- Option 2: add a separate short "service certificate" letter that always goes on time. Keep the experience letter holdable as today.
- Option 3: keep today's hold and only add the 10-day alert.
- **Recommendation: Option 1.** The MSO certificate already says what our experience letter says (designation, work, period). One letter means no confusion, and Option 3 still breaks the law.

**E2. How to model a pause (sabbatical, long absence, suspension pending inquiry)**
- Option 1: a new employment status, "paused", with a start date, an expected end and a reason from a company list. Login and approvals are off; the person is out of active headcount but keeps the record and service rules.
- Option 2: treat it as a long leave type in the leave module only. Login and approvals stay on.
- Option 3: company-defined statuses, as Zoho does.
- **Recommendation: Option 1,** with the reason list as a company setting (our "policy is configurable" rule). It fits the dated status model already in place (schema `EmploymentStatusPeriod`). Option 3 is flexible but makes payroll, gratuity and headcount rules hard to keep right.

**E3. E-sign and background-check providers (B1, B2)**
- Option 1: one Indian e-sign provider that offers Aadhaar eSign, DSC and simple click-sign in one contract (for example eMudhra, which Darwinbox uses, or a similar Indian provider). Use SpringVerify for background checks.
- Option 2: a global provider (DocuSign or Zoho Sign) now; Aadhaar eSign later.
- Option 3: keep our in-app one-time-code signing only, and add providers after launch.
- **Recommendation: Option 1.** Indian buyers ask for Aadhaar eSign. SpringVerify is the one vendor all three competitors connect to. Check prices and contract terms before signing; the adapters are already in place.

**E4. Joining-date correction (B5)**
- Option 1: HR corrects it as a "correction", approved by a second person. It is blocked when a processed payroll month would change, and leave, probation and service dates are worked out again.
- Option 2: allow it only before the person's first payroll.
- Option 3: no change. HR ends the record and hires again.
- **Recommendation: Option 1.** It reuses the correction type and the two-person rule. The payroll lock matches how Keka does it.

**E5. Scope of the People API (B3)**
- Option 1: a read-only employee API plus joiner, mover and leaver webhooks, under the same API keys and rate limits as the hiring API.
- Option 2: a full read-write API from the start.
- Option 3: SCIM user provisioning only.
- **Recommendation: Option 1.** It covers the IT, access and payroll hand-offs buyers ask for, and keeps writes inside our approval rules. Add writes later, one use case at a time.

---
Not checked: I did not run the app or open the screens, so "built" means the API and the page exist. The 10-day service certificate and the 21-day notice figures should be confirmed in the gazette before code timers use them.
